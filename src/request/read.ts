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
 *   - after "first", "then", "next", "finally", "after that", "ask", "have", "let" or "get", or
 *   - after a hand-off phrase ("hand it to", "pass that to", "send it over to").
 * "Research looks into level design, then design makes a concept" is therefore two steps, not three.
 *
 * A request that names no team follows the company's default route, and every team on it is
 * given the whole request. The coordinating team is never a step: it routes, it does not do
 * the work.
 */
export function readRequest(text: string, company: Company): Reading {
  if (!text.trim()) return { ok: false, problem: 'The request is empty.' };
  const mentions = findMentions(text, company);

  if (mentions.length === 0) {
    const steps = company.route.flatMap((stop, stage) => (typeof stop === 'string' ? [stop] : stop).map((team): Step => ({ team, task: text.trim(), stage })));
    if (steps.length > 0) return { ok: true, steps, route: 'default' };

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
    // "Look into X, research team." puts the task before the name.
    const before = tidy(text.slice(previousEnd, turn.leadStart));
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
    '|\\b(?:first|then|next|finally|lastly|after that|afterwards?|ask|have|let|get)\\b,?' +
    '|\\b(?:hand|pass|send|give)(?:s|ing)?\\s+(?:it|this|that|them|everything|the\\s+\\w+)\\s+(?:over\\s+|on\\s+)?to\\b' +
    ')\\s*(?:[-*•]\\s*)?(?:(?:the|our)\\s+)?$',
  'iu',
);
const ARTICLE = /(?:\b(?:the|our)\s+)$/iu;
const TEAM_WORD = /^\s+team\b/iu;

function findMentions(text: string, company: Company): Mention[] {
  const found: (Mention & { start: number })[] = [];

  for (const team of workingTeams(company)) {
    for (const name of namesFor(team)) {
      const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(name)}(?![\\p{L}\\p{N}])`, 'giu');
      for (const match of text.matchAll(pattern)) {
        const start = match.index;
        let end = start + match[0].length;
        const before = text.slice(0, start);

        const teamWord = TEAM_WORD.exec(text.slice(end));
        const leadIn = LEAD_IN.exec(before);
        if (!teamWord && !leadIn) continue;

        if (teamWord) end += teamWord[0].length;
        const leadStart = leadIn ? leadIn.index : start - (ARTICLE.exec(before)?.[0].length ?? 0);
        found.push({ team: team.id, start, end, leadStart });
      }
    }
  }

  // Earliest first; where two names start at the same place ("Player Research" and an alias
  // "player"), the longer one wins and anything overlapping it is dropped.
  found.sort((a, b) => a.start - b.start || b.end - a.end);
  const kept: Mention[] = [];
  let lastEnd = -1;
  for (const mention of found) {
    if (mention.start < lastEnd) continue;
    kept.push({ team: mention.team, leadStart: mention.leadStart, end: mention.end });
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
