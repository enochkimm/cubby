import type { Recording, RunSummary } from '../recording.ts';

/**
 * A recording's entry in a list of runs: its summary, with how it ended and what it holds
 * counted from the recording itself, so a list can say so without loading every run.
 *
 * `companyIs` is the company's tagline. A recording keeps the company as it was when the
 * run was made, which may be from before it had one, so a caller that has the company's
 * file to hand can pass today's.
 */
export function listed(recording: Recording, companyIs: string | undefined = recording.company.tagline): RunSummary {
  return {
    ...recording.summary,
    ...(companyIs ? { companyIs } : {}),
    status: recording.job.status,
    teams: new Set(recording.events.flatMap((event) => (event.type === 'step-started' ? [event.team] : []))).size,
    searches: recording.costs.reduce((n, cost) => n + (cost.searches ?? 0), 0),
    // A scripted run takes no time worth telling: its replies come from a file and its clock is fixed.
    ...(recording.summary.source.kind === 'model' ? { seconds: Math.round((Date.parse(recording.job.finishedAt) - Date.parse(recording.job.startedAt)) / 1000) } : {}),
    pictures: recording.assets.length,
    usd: recording.job.usd,
  };
}
