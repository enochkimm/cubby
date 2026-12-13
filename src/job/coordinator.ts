import type { Member, Team } from '../company/types.ts';
import { gradePrompt, summaryPrompt } from '../team/prompts.ts';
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
 * Reads the coordinator's grade from the first line of the reply. A reply with no readable
 * grade counts as "redo": when in doubt the work gets another pass, never a free one.
 */
export function parseGrade(reply: string): Grade {
  const lines = reply.trim().split('\n');
  const match = /grade\s*:\s*\**\s*(pass|redo)/iu.exec(lines[0] ?? '');
  if (!match) return { verdict: 'redo', notes: reply.trim() };
  return { verdict: match[1]?.toLowerCase() === 'pass' ? 'pass' : 'redo', notes: lines.slice(1).join('\n').trim() };
}

/**
 * The coordinator grades a team's finished work against the rubric. It does this for every
 * team, and the engine sends work back at most once, so grading adds a bounded cost.
 */
export async function gradeWork(coordinator: Coordinator, team: Team, brief: Brief, work: string): Promise<Grade> {
  return parseGrade(await say(coordinator, coordinator.member, 'grade', gradePrompt(brief, team, work), team.id));
}

/** The coordinator writes the short account of the job that the owner reads. */
export function summarise(coordinator: Coordinator, request: string, results: { team: string; title: string; text: string; status: string }[], waiting: string[], leftOut: string[] = []): Promise<string> {
  return say(coordinator, coordinator.member, 'summary', summaryPrompt(request, results, waiting, leftOut));
}
