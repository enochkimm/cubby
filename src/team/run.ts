import { rolesOf } from '../company/roles.ts';
import type { Company, Member, Team } from '../company/types.ts';
import type { MeteredCall } from '../cost/meter.ts';
import type { TeamEvent } from '../events.ts';
import type { Phase } from '../model/types.ts';
import { checkRules } from '../rules/check.ts';
import type { KnownSources, Violation } from '../rules/check.ts';
import { linksIn } from '../rules/required-sources.ts';
import type { SearchLedger, Source } from '../search/ledger.ts';
import { parseAssignments, parseReview, tidyWork, titleOf } from './parse.ts';
import { KEEP_LINKS, draftPrompt, partPrompt, planPrompt, reviewPrompt, revisePrompt, searchNote, systemFor } from './prompts.ts';
import type { Brief } from './prompts.ts';

/**
 * Output allowance per phase, in tokens. Current models think before they write, and that
 * thinking is spent from the same allowance. On Claude Haiku 5.5 at its default effort it can
 * come to more than the reply, which is why each figure is about three times what the
 * requested word count needs. The budget check prices every call at its full allowance, and
 * a reply that still runs out gets one more try at twice the figure (model/room.ts).
 */
export const OUTPUT_ALLOWANCE: Record<Phase, number> = {
  route: 1500,
  plan: 2000,
  part: 3000,
  draft: 4000,
  review: 2500,
  revise: 4000,
  grade: 2500,
  redo: 4000,
  summary: 2500,
};

export interface TeamRunOptions {
  company: Company;
  team: Team;
  brief: Brief;
  /** The only way to reach a model. It checks the cost caps before each call. */
  call: MeteredCall;
  /** The job's searches, when its model can search the web. Without it nobody searches. */
  search?: SearchLedger;
  notify: (event: TeamEvent) => void;
}

export interface TeamResult {
  title: string;
  text: string;
  /** House rules the finished work still breaks. Empty means the work can be handed on. */
  violations: Violation[];
  lead: string;
  /** The lead's own name on a team of one, where nobody else checks the work. */
  checker: string;
}

/** The moments when a member who may search does: writing something, not planning or judging it. */
const SEARCHING: ReadonlySet<Phase> = new Set(['part', 'draft', 'revise', 'redo']);
/** The phases whose reply is a whole piece of work, as against a plan, a review or a grade. */
const WRITES_WORK: ReadonlySet<Phase> = new Set(['draft', 'revise', 'redo', 'summary']);

/** Has one member say one thing, and tells whoever is watching before and after. */
export async function say(
  { company, team, call, notify, search }: Pick<TeamRunOptions, 'company' | 'team' | 'call' | 'notify' | 'search'>,
  member: Member,
  phase: Phase,
  prompt: string,
  about?: string,
): Promise<string> {
  const searches = member.searchesWeb && SEARCHING.has(phase) ? (search?.allow() ?? 0) : 0;
  notify({ type: 'speaking', member: member.name, phase });
  const reply = await call({
    model: company.model,
    system: systemFor(company, team, member),
    prompt: searches > 0 ? `${prompt}\n\n${searchNote(searches)}` : prompt,
    // A reply that searches thinks about what it found before it writes, and needs the room.
    // Without it the first real revision ran out, and was paid for twice.
    maxOutputTokens: OUTPUT_ALLOWANCE[phase] * (searches > 0 ? 2 : 1),
    who: { team: team.id, member: member.name, phase, ...(about ? { about } : {}) },
    ...(searches > 0 ? { search: { maxUses: searches } } : {}),
  });
  if (search && reply.searches?.length) {
    search.record(reply.searches, reply.searchesCharged ?? 0);
    notify({ type: 'searched', member: member.name, queries: reply.searches.map((s) => s.query), found: reply.searches.reduce((n, s) => n + s.found.length, 0) });
  }
  // A finished piece is saved and handed on, so wrapping a model adds around it is taken off.
  const text = WRITES_WORK.has(phase) ? tidyWork(reply.text) : reply.text.trim();
  if (!text) throw new Error(`${member.name} on the ${team.name} team returned an empty reply.`);
  notify({ type: 'spoke', member: member.name, phase, text });
  return text;
}

/**
 * One team doing one piece of work:
 *
 *   the lead splits it  ->  each teammate does a piece  ->  the lead writes the draft
 *   ->  the checker reviews it  ->  the lead revises
 *
 * A team of two skips the split: the lead drafts and the checker reviews. A team of one
 * drafts, and revises only if the draft breaks a house rule.
 *
 * The order is fixed here in code. Members never call each other, so a team cannot loop, and
 * the most a run can cost is known before it starts. Calls are made one at a time because the
 * cost caps depend on it (see cost/meter.ts).
 *
 * The house rules are checked twice. Problems in the draft go back to the lead with the
 * checker's notes, giving one chance to fix them. Problems in the revision are returned as
 * violations and the caller decides what happens to the work.
 */
export async function runTeam(options: TeamRunOptions): Promise<TeamResult> {
  const { company, team, brief, notify } = options;
  const { lead, checker, teammates } = rolesOf(team);
  // A team that can search has its sources held to what its searches returned.
  const searched = searchedBy(options);
  // Once anything has been found, whoever writes next is told to keep the links and add none.
  const keepLinks = () => (searched && searched.sources().length > 0 ? `\n\n${KEEP_LINKS}` : '');

  const pieces: { member: string; text: string }[] = [];
  if (teammates.length > 0) {
    const assignments = parseAssignments(await say(options, lead, 'plan', planPrompt(brief, teammates)), teammates);
    notify({ type: 'assigned', assignments });
    for (const assignment of assignments) {
      const member = teammates.find((m) => m.name === assignment.member);
      if (!member) continue;
      pieces.push({ member: member.name, text: await say(options, member, 'part', partPrompt(brief, lead, assignment)) });
    }
  }

  const draft = await say(options, lead, 'draft', draftPrompt(team, brief, pieces) + keepLinks());
  const draftViolations = checkRules(draft, team.id, company.rules, searched);
  if (draftViolations.length > 0) notify({ type: 'rule-broken', stage: 'draft', violations: draftViolations });

  let notes = '';
  let verdict: 'approve' | 'revise' = 'approve';
  if (checker) {
    ({ verdict, notes } = parseReview(await say(options, checker, 'review', reviewPrompt(brief, lead, draft))));
    notify({ type: 'reviewed', member: checker.name, verdict, notes });
  }

  // An approval from the checker does not excuse a broken rule: either one sends the draft back.
  const needsRevision = verdict === 'revise' || draftViolations.length > 0;
  const text = needsRevision ? await say(options, lead, 'revise', revisePrompt(brief, checker?.name, draft, notes, draftViolations) + keepLinks()) : draft;

  const violations = checkRules(text, team.id, company.rules, searched);
  if (violations.length > 0) notify({ type: 'rule-broken', stage: 'final', violations });

  return { title: titleOf(text, brief.task), text, violations, lead: lead.name, checker: (checker ?? lead).name };
}

/**
 * The lead rewrites finished work once more, because the coordinator sent it back. The
 * result is checked against the house rules like any other.
 */
export async function redoWork(options: TeamRunOptions, from: string, work: string, fixes: string): Promise<Pick<TeamResult, 'title' | 'text' | 'violations'>> {
  const { company, team, brief, notify } = options;
  const searched = searchedBy(options);
  const keepLinks = searched && searched.sources().length > 0 ? `\n\n${KEEP_LINKS}` : '';
  const text = await say(options, rolesOf(team).lead, 'redo', revisePrompt(brief, from, work, fixes, []) + keepLinks);
  const violations = checkRules(text, team.id, company.rules, searched);
  if (violations.length > 0) notify({ type: 'rule-broken', stage: 'final', violations });
  return { title: titleOf(text, brief.task), text, violations };
}

/**
 * What this team's links are held to, if it has anyone who may search: the pages the job's
 * searches returned, and any link it was given in the request or a hand-off, which it did
 * not make up. A team with nobody who searches has its links counted and nothing more.
 */
function searchedBy({ team, search, brief }: Pick<TeamRunOptions, 'team' | 'search' | 'brief'>): (KnownSources & { sources(): Source[] }) | undefined {
  if (!search || !team.members.some((member) => member.searchesWeb)) return undefined;
  const given = new Set(linksIn([brief.request, brief.task, ...(brief.handoffs ?? []).map((handoff) => handoff.text)].join('\n')));
  return { knows: (link) => search.knows(link) || given.has(link), sources: () => search.sources() };
}
