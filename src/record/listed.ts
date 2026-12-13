import type { Recording, RunSummary } from '../recording.ts';

/**
 * A recording's entry in a list of runs: its summary, with how it ended and what it holds
 * counted from the recording itself, so a list can say so without loading every run.
 */
export function listed(recording: Recording): RunSummary {
  return {
    ...recording.summary,
    status: recording.job.status,
    teams: new Set(recording.events.flatMap((event) => (event.type === 'step-started' ? [event.team] : []))).size,
    searches: recording.costs.reduce((n, cost) => n + (cost.searches ?? 0), 0),
    pictures: recording.assets.length,
  };
}
