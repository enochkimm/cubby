import fs from 'node:fs';
import path from 'node:path';
import { ApprovalGate } from '../approvals/gate.ts';
import { findProposals } from '../approvals/proposals.ts';
import { slugify } from '../company/define.ts';
import type { Company } from '../company/types.ts';
import { CostLog } from '../cost/log.ts';
import { BudgetStop, meter } from '../cost/meter.ts';
import type { JobEvent, JobStatus, Stamped } from '../events.ts';
import type { Model } from '../model/types.ts';
import type { Step } from '../request/read.ts';
import type { Violation } from '../rules/check.ts';
import { runTeam } from '../team/run.ts';
import { localStamp } from '../time.ts';
import type { Brief } from '../team/prompts.ts';
import type { Workspace } from '../workspace/paths.ts';
import { saveWork } from './save-work.ts';

export interface JobOptions {
  company: Company;
  request: string;
  /** The request as read by request/read.ts. */
  steps: Step[];
  model: Model;
  workspace: Workspace;
  /** Defaults to an id made from the start time and the request. */
  id?: string;
  /** Required when the model bills real money: the id of an approved "run" approval for this job. */
  runApproval?: string;
  onEvent?: (event: Stamped) => void;
  now?: () => Date;
}

/** How one team's step ended. */
export interface StepOutcome {
  team: string;
  task: string;
  status: 'done' | 'blocked';
  title: string;
  file: string;
  violations: Violation[];
  /** Ids of the approvals this team asked for. */
  approvals: string[];
}

/** The saved summary of a job. */
export interface JobRecord {
  id: string;
  company: string;
  request: string;
  billing: 'real' | 'simulated';
  steps: Step[];
  status: JobStatus;
  reason?: string;
  outcomes: StepOutcome[];
  usd: number;
  startedAt: string;
  finishedAt: string;
}

/** Thrown when a job that would spend real money has not been approved by a person. */
export class NotApproved extends Error {
  constructor() {
    super('This job would spend real money and has not been approved, so it was not started.');
    this.name = 'NotApproved';
  }
}

export function newJobId(request: string, now: Date): string {
  return `${localStamp(now)}-${slugify(request, 24)}`;
}

/**
 * Runs a request from first step to last. Each team works on its part; what it produces is
 * saved, then handed to the next team as the material to build on.
 *
 * A job ends early in three cases, and later teams do not run:
 *   - a team's work still breaks a house rule after revision. The work is saved, marked
 *     blocked, and not handed on, so a rule-breaking draft cannot become the next team's input.
 *   - a cost cap would be passed. Work already finished stays saved.
 *   - a model call fails.
 */
export async function runJob(options: JobOptions): Promise<JobRecord> {
  const { company, request, steps, model, workspace } = options;
  const now = options.now ?? (() => new Date());
  const startedAt = now();
  const id = options.id ?? newJobId(request, startedAt);

  const gate = new ApprovalGate(workspace.approvals, now);
  if (model.billing === 'real') {
    const approval = gate.list().find((a) => a.id === options.runApproval);
    if (approval?.kind !== 'run' || approval.job !== id || approval.status !== 'approved') throw new NotApproved();
  }

  fs.mkdirSync(workspace.jobs, { recursive: true });
  const eventsFile = path.join(workspace.jobs, `${id}.events.jsonl`);
  const emit = (event: JobEvent): void => {
    const stamped: Stamped = { ...event, at: now().toISOString() };
    fs.appendFileSync(eventsFile, `${JSON.stringify(stamped)}\n`);
    options.onEvent?.(stamped);
  };

  const log = new CostLog(workspace.costs);
  const call = meter({
    model,
    budget: company.budget,
    log,
    job: id,
    now,
    onCost: (usd, totalUsd) => emit({ type: 'cost', usd, totalUsd }),
  });

  emit({ type: 'job-started', job: id, company: company.name, request, billing: model.billing, steps });

  const outcomes: StepOutcome[] = [];
  let status: JobStatus = 'done';
  let reason: string | undefined;
  let handoff: Brief['handoff'];

  try {
    for (const [index, step] of steps.entries()) {
      const team = company.teams.find((t) => t.id === step.team);
      if (!team) throw new Error(`The request names a team "${step.team}" that this company does not have.`);
      const stepNumber = index + 1;
      emit({ type: 'step-started', step: stepNumber, team: team.id, task: step.task });

      const result = await runTeam({
        company,
        team,
        brief: handoff ? { request, task: step.task, handoff } : { request, task: step.task },
        call,
        notify: (event) => emit({ ...event, step: stepNumber, team: team.id }),
      });

      const blocked = result.violations.length > 0;
      const file = saveWork(workspace, {
        team: team.id,
        job: id,
        title: result.title,
        text: result.text,
        status: blocked ? 'blocked' : 'done',
        lead: result.lead,
        checker: result.checker,
        date: now(),
        simulated: model.billing === 'simulated',
      });
      emit({ type: 'work-saved', step: stepNumber, team: team.id, title: result.title, file, status: blocked ? 'blocked' : 'done' });

      // Blocked work asks for nothing: a request to spend or send should not outlive the work it came from.
      const approvals = blocked
        ? []
        : findProposals(result.text).map((proposal) => {
            const approval = gate.ask({ ...proposal, job: id, team: team.id });
            emit({ type: 'approval-asked', step: stepNumber, team: team.id, approval });
            return approval.id;
          });

      outcomes.push({ team: team.id, task: step.task, status: blocked ? 'blocked' : 'done', title: result.title, file, violations: result.violations, approvals });

      if (blocked) {
        status = 'blocked';
        reason = `The ${team.name} team's work still breaks a house rule after revision, so it was not handed on.`;
        break;
      }

      const next = steps[index + 1];
      if (next) {
        handoff = { from: team.name, title: result.title, text: result.text };
        emit({ type: 'handed-off', step: stepNumber, from: team.id, to: next.team });
      }
    }
  } catch (error) {
    status = error instanceof BudgetStop ? 'stopped' : 'failed';
    reason = error instanceof Error ? error.message : String(error);
  }

  const record: JobRecord = {
    id,
    company: company.slug,
    request,
    billing: model.billing,
    steps,
    status,
    ...(reason ? { reason } : {}),
    outcomes,
    usd: log.spentOnJob(id),
    startedAt: startedAt.toISOString(),
    finishedAt: now().toISOString(),
  };
  fs.writeFileSync(path.join(workspace.jobs, `${id}.json`), `${JSON.stringify(record, null, 2)}\n`);
  emit({ type: 'job-finished', job: id, status, ...(reason ? { reason } : {}), usd: record.usd });
  return record;
}
