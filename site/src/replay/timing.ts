import type { Company } from '../../../src/company/types.ts';
import { coordinatorOf } from '../../../src/company/roles.ts';
import { TYPICAL_SECONDS, teamSeconds } from '../../../src/cost/estimate.ts';
import type { OfficeState } from './state.ts';

/** The least a team that is still working is reckoned to have left, however long it has taken. */
const AT_LEAST = 5;

/**
 * How long a run being made has gone on, and a guess at how long it has left, at a moment.
 *
 * The time so far is exact: it is the moment less the stamp on the job's first event. The
 * time left is a reckoning from what teams have usually taken, so it is rough while most of
 * the job is ahead and close when little is. A team that has run past its usual time is
 * given a few seconds more and no promise.
 */
export function timeOf(state: OfficeState, company: Company, now: number): { elapsed: number; left: number | null } {
  const started = state.times.started ? Date.parse(state.times.started) : now;
  const end = state.times.ended ? Date.parse(state.times.ended) : now;
  const elapsed = Math.max(0, (end - started) / 1000);
  if (state.status !== 'running') return { elapsed, left: null };

  const onJob = new Set(state.steps.map((step) => step.team)).size;
  const usual = (id: string) => teamSeconds(company.teams.find((team) => team.id === id), onJob);
  const finished = (id: string) => state.work.some((work) => work.team === id);
  let left = 0;
  for (const step of state.steps) {
    if (finished(step.team)) continue;
    if (step.team === state.busyTeam && state.times.teamStarted) left += Math.max(AT_LEAST, usual(step.team) - (now - Date.parse(state.times.teamStarted)) / 1000);
    else left += usual(step.team);
  }
  const desk = coordinatorOf(company);
  if (desk && !finished(desk.team.id)) left += TYPICAL_SECONDS.summary;
  // Before the teams are settled, the coordinator's choosing is still to come as well.
  if (desk && state.route === null) left += TYPICAL_SECONDS.choosing;
  return { elapsed, left };
}
