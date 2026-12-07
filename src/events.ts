import type { Approval } from './approvals/gate.ts';
import type { Phase } from './model/types.ts';
import type { Step } from './request/read.ts';
import type { Violation } from './rules/check.ts';

/**
 * Everything that happens during a job, as a stream of small facts. The engine emits them
 * and knows nothing about who is listening: the terminal prints them, and a saved stream can
 * be replayed later exactly as it happened.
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

/** What happens inside one team's run. */
export type TeamEvent =
  | { type: 'speaking'; member: string; phase: Phase }
  | { type: 'spoke'; member: string; phase: Phase; text: string }
  | { type: 'assigned'; assignments: Assignment[] }
  | { type: 'rule-broken'; stage: 'draft' | 'final'; violations: Violation[] }
  | { type: 'reviewed'; member: string; verdict: Verdict; notes: string };

export type JobEvent =
  | { type: 'job-started'; job: string; company: string; request: string; billing: 'real' | 'simulated'; steps: Step[] }
  | { type: 'step-started'; step: number; team: string; task: string }
  | (TeamEvent & { step: number; team: string })
  | { type: 'work-saved'; step: number; team: string; title: string; file: string; status: 'done' | 'blocked' }
  | { type: 'approval-asked'; step: number; team: string; approval: Approval }
  | { type: 'handed-off'; step: number; from: string; to: string }
  | { type: 'cost'; team: string; member: string; usd: number; totalUsd: number }
  | { type: 'job-finished'; job: string; status: JobStatus; reason?: string; usd: number };

/** An event with the time it happened. */
export type Stamped = JobEvent & { at: string };
