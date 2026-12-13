import type { Member, Team } from '../company/types.ts';
import { namesFor } from '../company/validate.ts';
import { parseRuling } from '../team/parse.ts';
import { gradePrompt, routePrompt, summaryPrompt } from '../team/prompts.ts';
import type { Brief } from '../team/prompts.ts';
import { say } from '../team/run.ts';
import type { TeamRunOptions } from '../team/run.ts';

/** The coordinator: the one member of the front desk team, and how to reach a model as them. */
export type Coordinator = Pick<TeamRunOptions, 'company' | 'call' | 'notify'> & { team: Team; member: Member };

export interface Grade {
  verdict: 'pass' | 'redo';
  /** The fixes asked for, when the verdict is redo. */
  notes: string;
}

/**
 * Reads the coordinator's grade from the top of the reply. A reply with no readable
 * grade counts as "redo": when in doubt the work gets another pass, never a free one.
 */
export function parseGrade(reply: string): Grade {
  const { passed, notes } = parseRuling(reply, 'grade', 'pass');
  return { verdict: passed ? 'pass' : 'redo', notes };
}

/**
 * The coordinator grades a team's finished work against the rubric. It does this for every
 * team, and the engine sends work back at most once, so grading adds a bounded cost.
 */
export async function gradeWork(coordinator: Coordinator, team: Team, brief: Brief, work: string): Promise<Grade> {
  return parseGrade(await say(coordinator, coordinator.member, 'grade', gradePrompt(brief, team, work), team.id));
}

/** What the coordinator made of a request that names no team. */
export interface Choice {
  /**
   * The ids of the teams chosen. Empty when the coordinator judged that no team is needed,
   * which is a choice. Null when the reply could not be read, which is not, and every team
   * is to take the request.
   */
  teams: string[] | null;
  why: string;
}

/**
 * Reads the coordinator's choice of teams: a "TEAMS:" line naming them, or saying "all" or
 * "none". Names are matched as a request's are, so an alias or an id will do. A reply that
 * names no team that exists, and does not say "none", is not a choice, and the caller falls
 * back to every team: doing too much costs more, and doing the wrong thing costs the owner
 * their answer.
 */
export function parseChoice(reply: string, teams: Team[]): Choice {
  const lines = reply.trim().split('\n');
  const named = lines.map((line) => /^[\s>#*_-]*teams?\b[\s*_:=—–-]*(.+)$/iu.exec(line)?.[1]).find(Boolean) ?? '';
  const why = (lines.map((line) => /^[\s>#*_-]*why\b[\s*_:=—–-]*(.+)$/iu.exec(line)?.[1]).find(Boolean) ?? '').replace(/\*\*|__/g, '').trim();
  if (/^\W*(?:all|every|everyone|each)\b/iu.test(named)) return { teams: teams.map((team) => team.id), why };
  // "None" is an answer, as long as a reason came with it. Without one it is too thin to end a job on.
  if (/^\W*(?:none|no\s+teams?|nobody|no\s+one|n\/a)\b/iu.test(named)) return { teams: why ? [] : null, why };

  const said = ` ${named.replace(/\*\*|__|`/g, '').toLowerCase()} `;
  // The longest name is tried first, so "Player Research" is not also read as a team called "Player".
  const chosen = teams.filter((team) =>
    namesFor(team)
      .sort((a, b) => b.length - a.length)
      .some((name) => new RegExp(`(?<![\\p{L}\\p{N}])${name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'u').test(said)),
  );
  return { teams: chosen.length > 0 ? chosen.map((team) => team.id) : null, why };
}

/** The coordinator reads a request that names no team and chooses which teams it needs. */
export async function chooseTeams(coordinator: Coordinator, request: string, teams: Team[]): Promise<Choice> {
  return parseChoice(await say(coordinator, coordinator.member, 'route', routePrompt(request, teams)), teams);
}

/** The coordinator writes the short account of the job that the owner reads. */
export function summarise(coordinator: Coordinator, request: string, results: { team: string; title: string; text: string; status: string }[], waiting: string[], leftOut: string[] = [], chosen = false): Promise<string> {
  return say(coordinator, coordinator.member, 'summary', summaryPrompt(request, results, waiting, leftOut, chosen));
}
