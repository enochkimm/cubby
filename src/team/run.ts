import type { Company, Member, Team } from '../company/types.ts';
import type { MeteredCall } from '../cost/meter.ts';
import type { TeamEvent } from '../events.ts';
import type { Phase } from '../model/types.ts';
import { checkRules } from '../rules/check.ts';
import type { Violation } from '../rules/check.ts';
import { parseAssignments, parseReview, titleOf } from './parse.ts';
import { draftPrompt, partPrompt, planPrompt, reviewPrompt, revisePrompt, systemFor } from './prompts.ts';
import type { Brief } from './prompts.ts';

/**
 * Output allowance per phase, in tokens. Current models think before they write and that
 * thinking counts against the same allowance, so each figure is roughly twice what the
 * requested word count needs. The budget check prices every call at its full allowance.
 */
const OUTPUT_ALLOWANCE: Record<Phase, number> = {
  plan: 1000,
  part: 1500,
  draft: 2500,
  review: 1200,
  revise: 2500,
};

export interface TeamRunOptions {
  company: Company;
  team: Team;
  brief: Brief;
  /** The only way to reach a model. It checks the cost caps before each call. */
  call: MeteredCall;
  notify: (event: TeamEvent) => void;
}

export interface TeamResult {
  title: string;
  text: string;
  /** House rules the finished work still breaks. Empty means the work can be handed on. */
  violations: Violation[];
  lead: string;
  checker: string;
}

/**
 * One team doing one piece of work:
 *
 *   the lead splits it  ->  each teammate does a piece  ->  the lead writes the draft
 *   ->  the checker reviews it  ->  the lead revises
 *
 * The order is fixed here in code. Members never call each other, so a team cannot loop, and
 * the most a run can cost is known before it starts. Calls are made one at a time because the
 * cost caps depend on it (see cost/meter.ts).
 *
 * The house rules are checked twice. Problems in the draft go back to the lead with the
 * checker's notes, giving one chance to fix them. Problems in the revision are final: they
 * are returned as violations and the caller decides what happens to the work.
 */
export async function runTeam({ company, team, brief, call, notify }: TeamRunOptions): Promise<TeamResult> {
  const lead = memberWith(team, 'lead');
  const checker = memberWith(team, 'checker');
  const teammates = team.members.filter((m) => m.role === 'member');

  const say = async (member: Member, phase: Phase, prompt: string): Promise<string> => {
    notify({ type: 'speaking', member: member.name, phase });
    const reply = await call({
      model: company.model,
      system: systemFor(company, team, member),
      prompt,
      maxOutputTokens: OUTPUT_ALLOWANCE[phase],
      who: { team: team.id, member: member.name, phase },
    });
    const text = reply.text.trim();
    if (!text) throw new Error(`${member.name} on the ${team.name} team returned an empty reply.`);
    notify({ type: 'spoke', member: member.name, phase, text });
    return text;
  };

  const assignments = parseAssignments(await say(lead, 'plan', planPrompt(brief, teammates)), teammates);
  notify({ type: 'assigned', assignments });

  const pieces: { member: string; text: string }[] = [];
  for (const assignment of assignments) {
    const member = teammates.find((m) => m.name === assignment.member);
    if (!member) continue;
    pieces.push({ member: member.name, text: await say(member, 'part', partPrompt(brief, lead, assignment)) });
  }

  const draft = await say(lead, 'draft', draftPrompt(brief, pieces));
  const draftViolations = checkRules(draft, team.id, company.rules);
  if (draftViolations.length > 0) notify({ type: 'rule-broken', stage: 'draft', violations: draftViolations });

  const review = parseReview(await say(checker, 'review', reviewPrompt(brief, lead, draft)));
  notify({ type: 'reviewed', member: checker.name, ...review });

  // An approval from the checker does not excuse a broken rule: either one sends the draft back.
  const needsRevision = review.verdict === 'revise' || draftViolations.length > 0;
  const text = needsRevision ? await say(lead, 'revise', revisePrompt(brief, checker, draft, review.notes, draftViolations)) : draft;

  const violations = checkRules(text, team.id, company.rules);
  if (violations.length > 0) notify({ type: 'rule-broken', stage: 'final', violations });

  return { title: titleOf(text, brief.task), text, violations, lead: lead.name, checker: checker.name };
}

function memberWith(team: Team, role: 'lead' | 'checker'): Member {
  const member = team.members.find((m) => m.role === role);
  // defineCompany guarantees one of each; this guards a Company built by hand.
  if (!member) throw new Error(`The ${team.name} team has no ${role}.`);
  return member;
}
