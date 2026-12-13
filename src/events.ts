import type { Approval } from './approvals/gate.ts';
import type { Phase } from './model/types.ts';
import type { Step } from './request/read.ts';
import type { Violation } from './rules/check.ts';
import type { Trouble } from './trouble/plain.ts';

/**
 * Everything that happens during a job, as a stream of small facts. The engine emits them
 * and knows nothing about who is listening: the terminal prints them, the office animates
 * from them, and a saved stream can be replayed later exactly as it happened.
 */

export interface Assignment {
  member: string;
  task: string;
}

export type Verdict = 'approve' | 'revise';

/**
 *   done     every step finished and passed the house rules
 *   blocked  a team's work broke a house rule after revision, so it was not handed on
 *   stopped  a cost cap was reached
 *   failed   something went wrong (a model error, for example)
 */
export type JobStatus = 'done' | 'blocked' | 'stopped' | 'failed';

/** How a job's teams were settled. */
export type Route = 'named' | 'chosen' | 'default';

/** What one person says or does. `team` on the wrapped event is the speaker's own team. */
export type TeamEvent =
  | { type: 'speaking'; member: string; phase: Phase }
  | { type: 'spoke'; member: string; phase: Phase; text: string }
  /** The searches one reply made, and how many pages they returned between them. */
  | { type: 'searched'; member: string; queries: string[]; found: number }
  | { type: 'assigned'; assignments: Assignment[] }
  | { type: 'rule-broken'; stage: 'draft' | 'final'; violations: Violation[] }
  | { type: 'reviewed'; member: string; verdict: Verdict; notes: string };

/**
 * `step` counts from 1. Events from the coordinator that belong to no team's step (routing
 * the request, the closing summary) carry step 0.
 */
export type JobEvent =
  | { type: 'job-started'; job: string; company: string; request: string; billing: 'real' | 'simulated'; steps: Step[] }
  /** How the order of teams was decided: named in the request, or the company's default route. */
  /**
   * How the job's teams were settled: the request named them, the coordinator chose them
   * because it named none, or it went to every team on the default route. When they were
   * chosen, `steps` is what the job will now do, in place of the steps it started with.
   */
  | { type: 'routed'; by?: string; route: Route; steps?: Step[]; why?: string }
  /** `upNext` lists teams in the same stage that will start from the same hand-off once this one is done. */
  | { type: 'step-started'; step: number; team: string; task: string; upNext: string[] }
  | (TeamEvent & { step: number; team: string })
  /** The coordinator's grade for a team's finished work. `team` is the team that was graded. */
  | { type: 'graded'; step: number; team: string; by: string; verdict: 'pass' | 'redo'; notes: string }
  | { type: 'image-made'; step: number; team: string; file: string; brief: string; usd: number }
  | { type: 'image-skipped'; step: number; team: string; brief: string; reason: string }
  | { type: 'work-saved'; step: number; team: string; title: string; file: string; status: 'done' | 'blocked' }
  | { type: 'approval-asked'; step: number; team: string; approval: Approval }
  | { type: 'handed-off'; step: number; from: string; to: string; by?: string }
  | { type: 'cost'; team: string; member: string; usd: number; totalUsd: number }
  | { type: 'job-finished'; job: string; status: JobStatus; reason?: string; trouble?: Trouble; detail?: string; usd: number };

/** An event with the time it happened. */
export type Stamped = JobEvent & { at: string };
