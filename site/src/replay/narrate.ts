import { coordinatorOf, rolesOf } from '../../../src/company/roles.ts';
import type { Company, Team } from '../../../src/company/types.ts';
import type { JobStatus } from '../../../src/events.ts';
import type { Phase } from '../../../src/model/types.ts';
import type { OfficeState } from './state.ts';

/**
 * Turns the state of a run into the few words a visitor needs to follow it: one sentence
 * for what is happening now, the list of teams the job goes through with where each has got
 * to, and the steps inside the team that is working.
 *
 * All of it is derived from the same state the office is drawn from, so the words and the
 * picture cannot disagree.
 */

/** Where one team has got to in a run. */
export type Progress = 'done' | 'blocked' | 'now' | 'next' | 'later';

export interface FlowStep {
  /** A team id, or one of the two things the coordinator does at either end. */
  id: string;
  label: string;
  progress: Progress;
  /** The team whose room this step happens in, for looking at it. */
  team: string | null;
}

/** The steps a team goes through on one piece of work, as a visitor would name them. */
export const TEAM_STEPS = ['Split', 'Parts', 'Write up', 'Check', 'Grade'] as const;

const STEP_OF: Record<Phase, (typeof TEAM_STEPS)[number] | null> = {
  route: null,
  plan: 'Split',
  part: 'Parts',
  draft: 'Write up',
  review: 'Check',
  // A revision is the answer to a check, and a rework is the answer to a grade.
  revise: 'Check',
  grade: 'Grade',
  redo: 'Grade',
  summary: null,
};

/** One sentence saying what is happening at this moment. */
export function nowLine(state: OfficeState, company: Company): string {
  const nameOf = (id: string) => company.teams.find((team) => team.id === id)?.name ?? id;
  if (state.status === 'waiting') return '';
  if (state.status === 'finished') return ENDINGS[state.result?.status ?? 'done'];

  if (state.moment === 'handoff') {
    // Several hand-offs can leave one team together; name every team they go to.
    const last = state.handoffs.at(-1);
    const together = state.handoffs.filter((handoff) => handoff.from === last?.from);
    if (last) return `${last.by ?? 'The work'} ${last.by ? 'is carrying the work' : 'goes'} from ${nameOf(last.from)} to ${list(together.map((h) => nameOf(h.to)))}.`;
  }
  const { speaker } = state;
  if (speaker) {
    const busy = state.busyTeam ? nameOf(state.busyTeam) : 'the team';
    const doing: Record<Phase, string> = {
      route: 'is reading the request and choosing the teams',
      plan: 'is splitting up the work',
      part: 'is doing their part',
      draft: 'is writing it up',
      review: 'is checking the draft',
      revise: 'is fixing what the check found',
      grade: `is grading the work from ${busy}`,
      redo: 'is reworking it after the grade',
      summary: 'is writing the summary for you',
    };
    return `${speaker.member} ${doing[speaker.phase]}.`;
  }

  if (state.busyTeam) return `${nameOf(state.busyTeam)} is starting.`;

  const coordinator = coordinatorOf(company);
  return coordinator ? `${coordinator.member.name} is reading the request.` : 'The request has arrived.';
}

const ENDINGS: Record<JobStatus, string> = {
  done: 'The job is done.',
  blocked: 'Blocked by a house rule.',
  stopped: 'Stopped at the cost cap.',
  failed: 'The job could not finish.',
};

/**
 * The run as a list of steps, from the request arriving to the summary. Teams that the
 * request did not name are not on it. When the coordinator is choosing the teams, every
 * team it may choose is listed until it has chosen, and then only the ones it kept.
 */
export function flowOf(state: OfficeState, company: Company): FlowStep[] {
  const coordinator = coordinatorOf(company);
  const nameOf = (id: string) => company.teams.find((team) => team.id === id)?.name ?? id;
  const started = state.status !== 'waiting';
  const finished = state.status === 'finished';
  const firstTeamStarted = state.busyTeam !== null || state.work.length > 0 || finished;
  const flow: FlowStep[] = [];

  if (coordinator) {
    flow.push({ id: 'route', label: `${coordinator.member.name} reads the request`, progress: firstTeamStarted ? 'done' : started ? 'now' : 'later', team: coordinator.team.id });
  }

  for (const step of state.steps) {
    const saved = state.work.find((work) => work.team === step.team);
    // A team is still "now" while its finished work is being graded or carried on.
    const progress: Progress = saved?.status === 'blocked' ? 'blocked' : saved && state.busyTeam !== step.team ? 'done' : state.busyTeam === step.team ? (saved ? 'done' : 'now') : state.upNext.includes(step.team) ? 'next' : 'later';
    flow.push({ id: step.team, label: nameOf(step.team), progress, team: step.team });
  }

  if (coordinator) {
    const summarising = state.speaker?.phase === 'summary';
    const summarised = state.work.some((work) => work.team === coordinator.team.id);
    flow.push({ id: 'summary', label: `${coordinator.member.name} writes the summary`, progress: summarised ? 'done' : summarising ? 'now' : 'later', team: coordinator.team.id });
  }
  return flow;
}

/**
 * The steps inside the working team, and which one it is on. A team too small for a step
 * does not have it: one person does not split work, and nobody checks a team of one.
 */
export function teamSteps(state: OfficeState, team: Team, graded: boolean): { steps: string[]; current: string | null } {
  const { teammates, checker } = rolesOf(team);
  const steps = TEAM_STEPS.filter((step) => {
    if (step === 'Split' || step === 'Parts') return teammates.length > 0;
    if (step === 'Check') return checker !== undefined;
    if (step === 'Grade') return graded;
    return true;
  });
  const current = state.speaker ? STEP_OF[state.speaker.phase] : null;
  return { steps: [...steps], current };
}

/**
 * The room to look at to see what is happening: the team at work, and the whole office (null)
 * while work is carried between rooms or nothing is going on. The summary is also watched
 * from the whole office, because the coordinator starts it in whichever room they graded
 * last and crosses the office to write it at the front desk.
 */
export function roomToWatch(state: OfficeState): string | null {
  if (state.status !== 'running' || state.moment === 'handoff') return null;
  if (state.speaker?.phase === 'summary') return null;
  return state.busyTeam;
}

function list(words: string[]): string {
  return words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
}
