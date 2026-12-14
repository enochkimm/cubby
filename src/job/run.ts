import { ApprovalGate } from '../approvals/gate.ts';
import { findProposals } from '../approvals/proposals.ts';
import { slugify } from '../company/define.ts';
import { coordinatorOf } from '../company/roles.ts';
import type { Company, Team } from '../company/types.ts';
import { CostLog } from '../cost/log.ts';
import { BudgetStop, meter } from '../cost/meter.ts';
import { withSecondTry } from '../model/room.ts';
import { SearchLedger } from '../search/ledger.ts';
import type { JobEvent, JobStatus, Route, Stamped } from '../events.ts';
import { findImageBriefs, placeImage } from '../images/briefs.ts';
import type { ImageMaker } from '../images/types.ts';
import type { Model } from '../model/types.ts';
import type { Step } from '../request/read.ts';
import type { Violation } from '../rules/check.ts';
import { providerOf } from '../model/provider.ts';
import { plainError } from '../trouble/plain.ts';
import type { Trouble } from '../trouble/plain.ts';
import type { Store } from '../store/types.ts';
import type { Brief } from '../team/prompts.ts';
import { redoWork, runTeam } from '../team/run.ts';
import { titleOf } from '../team/parse.ts';
import { localStamp } from '../time.ts';
import { chooseTeams, gradeWork, summarise } from './coordinator.ts';
import type { Coordinator } from './coordinator.ts';

/** At most this many pictures are made for one team's piece of work, however many briefs it holds. */
const MAX_IMAGES_PER_STEP = 2;

export interface JobOptions {
  company: Company;
  request: string;
  /** The request as read by request/read.ts. */
  steps: Step[];
  /**
   * Whether the request named its teams or follows the company's default route. A request
   * on the default route names no team, and when the company has a coordinator the job
   * begins with the coordinator choosing which of those teams it needs.
   */
  route?: 'named' | 'default';
  model: Model;
  /** Where costs, approvals, events and the work itself are kept. */
  store: Store;
  /** The images add-on, when it is on. Without it, image briefs stay in the work as text. */
  images?: ImageMaker;
  /** Defaults to an id made from the start time and the request. */
  id?: string;
  /** Required when anything bills real money: the id of an approved "run" approval for this job. */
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
  /** Paths of the pictures made for this work. */
  images: string[];
  /** How the coordinator graded it, when there is a coordinator and the work was not blocked. A redo was reworked once and stands. */
  grade?: 'pass' | 'redo';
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
  /** When the job failed for a reason outside it, such as a refused key: what kind, and the provider's own words. */
  trouble?: Trouble;
  detail?: string;
  outcomes: StepOutcome[];
  /** The coordinator's summary for the owner, when the company has a coordinator. */
  summary?: { title: string; file: string };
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
 * The steps for the chosen teams only, with their stages counted again from nought. Teams
 * that shared a stage still share one, so they start from the same hand-off as before.
 */
function narrowed(steps: Step[], teams: string[]): Step[] {
  const kept = steps.filter((step) => teams.includes(step.team));
  const stages = [...new Set(kept.map((step) => step.stage))].sort((a, b) => a - b);
  return kept.map((step) => ({ ...step, stage: stages.indexOf(step.stage) }));
}

/**
 * What the coordinator is given in place of work that was blocked. The work itself is
 * withheld, since it broke a rule, but the reason is passed on so the summary can tell the
 * owner why a team produced nothing instead of reporting that no reason was given.
 */
function notHandedOn(violations: Violation[]): string {
  const why = violations.map((v) => `- ${v.message}`).join('\n');
  return `(Blocked, and not handed on. It still broke ${violations.length === 1 ? 'this house rule' : 'these house rules'} after revision:\n${why})`;
}

/**
 * Runs a request from first step to last.
 *
 * Steps are grouped into stages. Each team works on its part; what it produces is graded by
 * the coordinator (and sent back once if it is weak), saved, and then handed to every team in
 * the next stage as the material to build on. Teams that share a stage start from the same
 * hand-off. They still run one after the other, because the cost caps are only hard caps
 * when calls are made one at a time.
 *
 * A job ends early in three cases, and later teams do not run:
 *   - a team's work still breaks a house rule after revision. The work is saved, marked
 *     blocked, and not handed on, so a rule-breaking draft cannot become the next team's input.
 *   - a cost cap would be passed. Work already finished stays saved.
 *   - a model call fails.
 */
export async function runJob(options: JobOptions): Promise<JobRecord> {
  const { company, request, model, store, images } = options;
  // The steps the job will do. They are narrowed once, at the start, if the coordinator chooses the teams.
  let steps = options.steps;
  const now = options.now ?? (() => new Date());
  const startedAt = now();
  const id = options.id ?? newJobId(request, startedAt);
  const simulated = model.billing === 'simulated';

  if (simulated && images?.billing === 'real') throw new Error('A simulated run cannot make real images, which cost money. Turn the images add-on off, or run for real.');

  const gate = new ApprovalGate(store, now);
  if (!simulated) {
    const approval = gate.list().find((a) => a.id === options.runApproval);
    if (approval?.kind !== 'run' || approval.job !== id || approval.status !== 'approved') throw new NotApproved();
  }

  const emit = (event: JobEvent): void => {
    const stamped: Stamped = { ...event, at: now().toISOString() };
    store.appendEvent(id, stamped);
    options.onEvent?.(stamped);
  };

  const log = new CostLog(store);
  const call = withSecondTry(
    meter({
      model,
      budget: company.budget,
      log,
      job: id,
      now,
      onCost: (who, usd, totalUsd) => emit({ type: 'cost', team: who.team, member: who.member, usd, totalUsd }),
    }),
  );

  // One ledger for the whole job: the limit on searches is the job's, and a page one team
  // found is a page the next may cite.
  const search = model.searches ? new SearchLedger() : undefined;

  const front = coordinatorOf(company);
  // Everything the coordinator says is reported under its own team, against whichever step it concerns.
  const coordinatorAt = (step: number): Coordinator | undefined =>
    front && { company, call, team: front.team, member: front.member, notify: (event) => emit({ ...event, step, team: front.team.id }) };

  emit({ type: 'job-started', job: id, company: company.name, request, billing: model.billing, steps });
  let route: Route = options.route ?? 'named';
  /** The coordinator's own answer, when it judged that the request needs no team. */
  let answer: string | undefined;

  const outcomes: StepOutcome[] = [];
  const finished: { team: Team; title: string; text: string; stage: number }[] = [];
  let status: JobStatus = 'done';
  let reason: string | undefined;
  let trouble: Trouble | undefined;
  let detail: string | undefined;

  try {
    // A request that names no team would go to every team. The coordinator reads it first and
    // keeps only the teams it needs, in the order work reaches them. With no coordinator, or
    // a reply that cannot be read, it goes to every team as before.
    const coordinator = coordinatorAt(0);
    if (route === 'default' && coordinator) {
      const offered = company.teams.filter((team) => steps.some((step) => step.team === team.id));
      const choice = await chooseTeams(coordinator, request, offered);
      if (choice.teams) {
        steps = narrowed(steps, choice.teams);
        route = 'chosen';
        // No team at all: the coordinator's sentence is the whole of the job's result.
        if (steps.length === 0) answer = choice.why;
      }
      emit({ type: 'routed', by: coordinator.member.name, route, ...(route === 'chosen' ? { steps } : {}), ...(choice.why ? { why: choice.why } : {}) });
    } else {
      emit({ type: 'routed', ...(front ? { by: front.member.name } : {}), route });
    }

    for (const [index, step] of steps.entries()) {
      const team = company.teams.find((t) => t.id === step.team);
      if (!team) throw new Error(`The request names a team "${step.team}" that this company does not have.`);
      const stepNumber = index + 1;
      const upNext = steps.slice(index + 1).filter((s) => s.stage === step.stage).map((s) => s.team);
      emit({ type: 'step-started', step: stepNumber, team: team.id, task: step.task, upNext });

      const handoffs = finished.filter((f) => f.stage === step.stage - 1).map((f) => ({ from: f.team.name, title: f.title, text: f.text }));
      const brief: Brief = handoffs.length > 0 ? { request, task: step.task, handoffs } : { request, task: step.task };
      const teamRun = { company, team, brief, call, ...(search ? { search } : {}), notify: (event: Parameters<Coordinator['notify']>[0]) => emit({ ...event, step: stepNumber, team: team.id }) };

      let result: { title: string; text: string; violations: Violation[]; lead: string; checker: string } = await runTeam(teamRun);

      // The coordinator grades work that passed the house rules, and may send it back once.
      const coordinator = coordinatorAt(stepNumber);
      let graded: 'pass' | 'redo' | undefined;
      if (coordinator && result.violations.length === 0) {
        const grade = await gradeWork(coordinator, team, brief, result.text);
        emit({ type: 'graded', step: stepNumber, team: team.id, by: coordinator.member.name, ...grade });
        graded = grade.verdict;
        if (grade.verdict === 'redo') result = { ...result, ...(await redoWork(teamRun, coordinator.member.name, result.text, grade.notes)) };
      }

      const blocked = result.violations.length > 0;
      const made = blocked ? { text: result.text, files: [] } : await makeImages(result.text, team, stepNumber);
      const file = store.saveWork({
        team: team.id,
        job: id,
        title: result.title,
        text: made.text,
        status: blocked ? 'blocked' : 'done',
        lead: result.lead,
        checker: result.checker,
        date: now(),
        simulated,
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

      outcomes.push({ team: team.id, task: step.task, status: blocked ? 'blocked' : 'done', title: result.title, file, violations: result.violations, approvals, images: made.files, ...(graded ? { grade: graded } : {}) });

      if (blocked) {
        status = 'blocked';
        reason = `The ${team.name} team's work still breaks a house rule after revision, so it was not handed on.`;
        break;
      }
      finished.push({ team, title: result.title, text: made.text, stage: step.stage });

      // When a stage is complete, each of its results goes to each team in the next stage.
      const next = steps[index + 1];
      if (next && next.stage !== step.stage) {
        const receivers = steps.filter((s) => s.stage === next.stage);
        for (const giver of finished.filter((f) => f.stage === step.stage)) {
          for (const receiver of receivers) emit({ type: 'handed-off', step: stepNumber, from: giver.team.id, to: receiver.team, ...(front ? { by: front.member.name } : {}) });
        }
      }
    }
  } catch (error) {
    status = error instanceof BudgetStop ? 'stopped' : 'failed';
    // A refused key or a service in trouble is told in plain words, with the original kept beside it.
    const plain = plainError(error, providerOf(company.model));
    reason = plain?.says ?? (error instanceof Error ? error.message : String(error));
    trouble = plain?.trouble;
    detail = plain?.detail;
  }

  // The coordinator's summary for the owner. It is worth having however the job ended, so a
  // problem writing it is noted and does not change the job's own outcome.
  let summary: JobRecord['summary'];
  const coordinator = coordinatorAt(0);
  if (coordinator && answer !== undefined && status === 'done') {
    // Nobody worked, so there is nothing to summarise and no call to make. The coordinator's
    // own sentence is saved as the job's one piece, so the owner has their answer to read.
    const title = 'No team was needed';
    const text = `# ${title}\n\n${answer}\n\n*${coordinator.member.name} read the request and sent it to no team.*`;
    const file = store.saveWork({ team: coordinator.team.id, job: id, title, text, status: 'done', lead: coordinator.member.name, checker: coordinator.member.name, date: now(), simulated });
    emit({ type: 'work-saved', step: 0, team: coordinator.team.id, title, file, status: 'done' });
    summary = { title, file };
  } else if (coordinator && outcomes.length > 0 && status !== 'failed') {
    try {
      const waiting = gate.list().filter((a) => a.job === id && a.status === 'pending' && a.kind !== 'run').map((a) => `${a.kind}${a.usd !== undefined ? ` $${a.usd}` : ''}: ${a.what}`);
      const results = outcomes.map((o) => ({
        team: company.teams.find((t) => t.id === o.team)?.name ?? o.team,
        title: o.title,
        // What has already happened to the piece, so the summary does not guess at it.
        status: o.status === 'blocked' ? 'blocked' : o.grade === 'redo' ? 'done, graded and reworked once' : o.grade === 'pass' ? 'done, graded: pass' : 'done',
        text: finished.find((f) => f.team.id === o.team)?.text ?? notHandedOn(o.violations),
      }));
      // Teams the request did not name, or the coordinator left out. A team the job never reached because it stopped early is not one of these.
      const leftOut = company.teams.filter((t) => t.kind !== 'front-desk' && !steps.some((s) => s.team === t.id)).map((t) => t.name);
      const text = await summarise(coordinator, request, results, waiting, leftOut, route === 'chosen');
      const title = titleOf(text, 'Summary');
      const file = store.saveWork({ team: coordinator.team.id, job: id, title, text, status: 'done', lead: coordinator.member.name, checker: coordinator.member.name, date: now(), simulated });
      emit({ type: 'work-saved', step: 0, team: coordinator.team.id, title, file, status: 'done' });
      summary = { title, file };
    } catch (error) {
      if (status === 'done') {
        status = error instanceof BudgetStop ? 'stopped' : 'failed';
        const plain = plainError(error, providerOf(company.model));
        reason = `The work is finished, but the summary could not be written. ${plain?.says ?? (error instanceof Error ? error.message : String(error))}`;
        trouble = plain?.trouble;
        detail = plain?.detail;
      }
    }
  }

  const record: JobRecord = {
    id,
    company: company.slug,
    request,
    billing: model.billing,
    steps,
    status,
    ...(reason ? { reason } : {}),
    ...(trouble ? { trouble } : {}),
    ...(detail ? { detail } : {}),
    outcomes,
    ...(summary ? { summary } : {}),
    usd: log.spentOnJob(id),
    startedAt: startedAt.toISOString(),
    finishedAt: now().toISOString(),
  };
  store.saveJob(record);
  emit({ type: 'job-finished', job: id, status, ...(reason ? { reason } : {}), ...(trouble ? { trouble } : {}), ...(detail ? { detail } : {}), usd: record.usd });
  return record;

  /**
   * Turns the image briefs in a piece of work into pictures, when the images add-on is on.
   * Each picture is checked against the cost caps before it is made, at its expected price,
   * and one that would not fit is skipped rather than stopping the job: the brief stays in
   * the work, so nothing is lost. A picture that fails to generate is skipped the same way.
   */
  async function makeImages(text: string, team: Team, step: number): Promise<{ text: string; files: string[] }> {
    const briefs = findImageBriefs(text);
    const files: string[] = [];
    const skip = (brief: string, why: string) => emit({ type: 'image-skipped', step, team: team.id, brief, reason: why });

    for (const [n, brief] of briefs.entries()) {
      if (!images) {
        skip(brief.prompt, 'The images add-on is off, so the brief is kept as text.');
        continue;
      }
      if (n >= MAX_IMAGES_PER_STEP) {
        skip(brief.prompt, `Only ${MAX_IMAGES_PER_STEP} images are made for one piece of work.`);
        continue;
      }
      const jobSpent = log.spentOnJob(id);
      if (jobSpent + images.usdEach > company.budget.perJobUsd || log.spentInMonth(now()) + images.usdEach > company.budget.perMonthUsd) {
        skip(brief.prompt, `Making it could pass a cost cap ($${jobSpent.toFixed(4)} of $${company.budget.perJobUsd.toFixed(2)} is spent on this job, and an image costs about $${images.usdEach.toFixed(2)}).`);
        continue;
      }
      try {
        const image = await images.make({ prompt: brief.prompt, aspect: brief.aspect });
        const name = `${localStamp(now())}-${slugify(team.id, 20)}-image-${n + 1}.${image.extension}`;
        const file = store.saveAsset(team.id, name, image.bytes);
        log.record({ at: now().toISOString(), job: id, team: team.id, member: team.members.find((m) => m.makesImages)?.name ?? team.members[0]?.name ?? '', phase: 'image', model: images.model, inputTokens: 0, outputTokens: 0, usd: images.usdEach, billing: images.billing });
        emit({ type: 'cost', team: team.id, member: team.members.find((m) => m.makesImages)?.name ?? '', usd: images.usdEach, totalUsd: log.spentOnJob(id) });
        emit({ type: 'image-made', step, team: team.id, file, brief: brief.prompt, usd: images.usdEach });
        text = placeImage(text, brief.line, brief.prompt, name);
        files.push(file);
      } catch (error) {
        skip(brief.prompt, error instanceof Error ? error.message : String(error));
      }
    }
    return { text, files };
  }
}
