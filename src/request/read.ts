import { workingTeams } from '../company/roles.ts';
import type { Company } from '../company/types.ts';
import { namesFor } from '../company/validate.ts';

/** One team's turn in a request. */
export interface Step {
  /** Team id. */
  team: string;
  /** The words of the request that describe this team's part. */
  task: string;
  /**
   * Which stage of the job this turn belongs to, counting from 0. Teams in the same stage
   * work from the same hand-off and pass their results on together.
   */
  stage: number;
}

export type Reading = { ok: true; steps: Step[]; route: 'named' | 'default' } | { ok: false; problem: string };

/** A request is a chain of hand-offs, and each link costs model calls. Six is plenty for one job. */
export const MAX_STEPS = 6;

/** The fewest words a request that names no team can have. "hi" is not a job for six teams. */
const FEWEST_WORDS = 3;

/**
 * Verbs that name a kind of team when they open a sentence. Kept to the few that leave no
 * doubt: "build" and "develop" are not here, because a plan can be built and a strategy developed.
 */
const VERBS: Partial<Record<string, string[]>> = {
  research: ['investigate'],
  design: ['sketch', 'draw'],
  writing: ['write'],
  development: ['code', 'program'],
};

/** Ways of asking for all the teams without naming one: "every team", "all six teams", "the whole office". */
const EVERY_TEAM = /\b(?:every team|each team|all (?:of )?(?:the |our |your )?(?:\w+ )?teams|the whole (?:office|studio|company))\b/iu;

/**
 * Reads a plain-words request into ordered steps: which team, then which team, and what each
 * is asked to do. Done with pattern matching rather than a model call so that it is free,
 * instant, and gives the same answer every time; the reading can be shown before any money
 * is spent.
 *
 * Team names are often everyday words ("design", "research"), so a name only counts as naming
 * the team where it reads as one:
 *   - followed by the word "team" ("the design team"), or
 *   - at the start of the request, a sentence or a list item, or
 *   - after "first", "then", "next", "finally", "after that", "ask", "have", "let" or "get",
 *     or after "can", "could", "would" or "will" ("Can research find..."), or
 *   - after a hand-off phrase ("hand it to", "pass that to", "send it over to"), or
 *   - joined to a team already named ("research and strategy", "design, writing and operations").
 * "Research looks into level design, then design makes a concept" is therefore two steps, not three.
 *
 * A team is also named by naming someone on it ("Ask Mara to..."), and by a few verbs that
 * say plainly whose work it is when they open a sentence ("Write a tweet" is for the writers).
 *
 * A request that names no team follows the company's default route, and every team on it is
 * given the whole request. It is marked as the default, which lets a coordinator narrow it,
 * unless it asks for every team in so many words. The coordinating team is never a step: it
 * routes, it does not do the work.
 */
export function readRequest(text: string, company: Company): Reading {
  if (!text.trim()) return { ok: false, problem: 'The request is empty.' };
  const mentions = findMentions(text, company);

  if (mentions.length === 0) {
    // Every team on the route would be paid to work on this, so it has to be something to work on.
    if (text.trim().split(/\s+/u).length < FEWEST_WORDS) {
      return { ok: false, problem: 'That is too short for the teams to work from. Say in a sentence what you want made, found out or decided.' };
    }
    const steps = company.route.flatMap((stop, stage) => (typeof stop === 'string' ? [stop] : stop).map((team): Step => ({ team, task: text.trim(), stage })));
    // "I want every team to weigh in" names them all at once. That is the person's choice of
    // teams, so it is followed as one, and no coordinator is asked to narrow it.
    if (steps.length > 0) return { ok: true, steps, route: EVERY_TEAM.test(text) ? 'named' : 'default' };

    const [first, second] = workingTeams(company);
    const example = second ? `"${first?.name} looks into …, then ${second.name} …"` : `"${first?.name} looks into …"`;
    return {
      ok: false,
      problem:
        `No team is named in that request, and this company has no default route. Name a team at the start of a sentence or after "then", for example ${example}. ` +
        `Teams: ${workingTeams(company).map((t) => t.name).join(', ')}.`,
    };
  }

  // A team named twice in a row is still one turn.
  const turns = mentions.filter((m, i) => i === 0 || mentions[i - 1]?.team !== m.team);
  if (turns.length > MAX_STEPS) {
    return { ok: false, problem: `That request has ${turns.length} steps. The most one request can have is ${MAX_STEPS}; split it into two requests.` };
  }

  const steps = turns.map((turn, i): Step => {
    const next = turns[i + 1];
    const previousEnd = i === 0 ? 0 : (turns[i - 1]?.end ?? 0);
    const after = tidy(text.slice(turn.end, next ? next.leadStart : text.length));
    // "Look into X, research team." puts the task before the name. Only the first team can be
    // named that way: before a later one, the words are the team before's task, not its own.
    const before = i === 0 ? tidy(text.slice(previousEnd, turn.leadStart)) : '';
    return { team: turn.team, task: after || before || text.trim(), stage: i };
  });

  return { ok: true, steps, route: 'named' };
}

interface Mention {
  team: string;
  /** Where the words leading into the name begin ("then the " in "then the design team"). */
  leadStart: number;
  end: number;
}

// The text before a name, when the name opens a clause. Anchored at the end of that text.
const LEAD_IN = new RegExp(
  '(?:' +
    '(?:^|\\n)\\s*\\d+[.)]' + // a numbered list item; first, so the number is not left on the previous task
    '|^|[.!?;:\\n)]' + // start of the request, of a sentence, or of a bulleted item
    '|\\b(?:first|then|next|finally|lastly|after that|afterwards?|ask|have|let|get|can|could|would|will)\\b,?' +
    '|\\b(?:hand|pass|send|give)(?:s|ing)?\\s+(?:it|this|that|them|everything|the\\s+\\w+)\\s+(?:over\\s+|on\\s+)?to\\b' +
    ')\\s*(?:[-*•]\\s*)?(?:(?:the|our)\\s+)?$',
  'iu',
);
const ARTICLE = /(?:\b(?:the|our)\s+)$/iu;
const TEAM_WORD = /^\s+team\b/iu;
// What stands between two teams named together: "research and strategy", "design, writing & operations".
const JOINED = /^\s*(?:,\s*)?(?:(?:and|&|plus)\s+)?(?:(?:the|our)\s+)?$/iu;
// The start of the request, of a sentence, or of a list item, which is where a verb gives an instruction.
const CLAUSE_START = /(?:^|[.!?;:\n)]|(?:^|\n)\s*\d+[.)]|\b(?:then|next|finally|lastly|after that),?)\s*(?:[-*•]\s*)?(?:please\s+)?$/iu;

/** A place in the request where a team may be named, and how sure that reading is. */
interface Candidate extends Mention {
  start: number;
  /** True when the words around it say it names the team. False for a bare word, which counts only when joined to a sure one. */
  sure: boolean;
}

function findMentions(text: string, company: Company): Mention[] {
  const found: Candidate[] = [];
  const occurrences = (word: string) => text.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(word)}(?![\\p{L}\\p{N}])`, 'giu'));

  for (const team of workingTeams(company)) {
    // The team's own names, and the names of the people on it.
    for (const name of [...namesFor(team), ...team.members.map((member) => member.name)]) {
      for (const match of occurrences(name)) {
        const start = match.index;
        let end = start + match[0].length;
        const before = text.slice(0, start);

        const teamWord = TEAM_WORD.exec(text.slice(end));
        const leadIn = LEAD_IN.exec(before);
        if (teamWord) end += teamWord[0].length;
        const leadStart = leadIn ? leadIn.index : start - (ARTICLE.exec(before)?.[0].length ?? 0);
        found.push({ team: team.id, start, end, leadStart, sure: Boolean(teamWord ?? leadIn) });
      }
    }
    // A verb that says whose work it is. It stays in the task: "Write a tweet" is what to do.
    for (const verb of (team.kind && VERBS[team.kind]) || []) {
      for (const match of occurrences(verb)) {
        const lead = CLAUSE_START.exec(text.slice(0, match.index));
        if (lead) found.push({ team: team.id, start: match.index, end: match.index, leadStart: lead.index + (/^[.!?;:\n)]/u.test(lead[0]) ? 1 : 0), sure: true });
      }
    }
  }

  // Earliest first; where two names start at the same place ("Player Research" and an alias
  // "player"), the longer one wins and anything overlapping it is dropped. A bare word is
  // kept only when it is joined to the team named just before it.
  found.sort((a, b) => a.start - b.start || b.end - a.end);
  const kept: Mention[] = [];
  let lastEnd = -1;
  for (const mention of found) {
    if (mention.start < lastEnd) continue;
    const joined = lastEnd >= 0 && JOINED.test(text.slice(lastEnd, mention.start));
    if (!mention.sure && !joined) continue;
    kept.push({ team: mention.team, leadStart: mention.sure ? mention.leadStart : lastEnd, end: mention.end });
    lastEnd = mention.end;
  }
  return kept;
}

/** Trims the joining words and punctuation left at the edges of a task once the team name is cut out. */
function tidy(fragment: string): string {
  return fragment
    .replace(/^[\s,:;.–—-]+/u, '')
    .replace(/^(?:(?:should|will|can|could|please|to|needs? to|is to)\s+)+/iu, '')
    .replace(/(?:[\s,:;.&–—-]+|\b(?:and|then)\b)+$/iu, '')
    .trim();
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
