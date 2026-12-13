import type { RunSummary } from '../../src/recording.ts';

export interface RunGroup {
  key: string;
  title: string;
  /** A line saying what the runs under the title have in common. */
  about?: string;
  runs: RunSummary[];
}

/**
 * Recorded runs sorted into the groups a visitor chooses from. A run belongs to its company,
 * because each company has an office of its own. The exception is a series: runs of one
 * request that differ in one thing, such as the model. Those go under the series' own
 * heading, after the companies and cheapest first, so they can be compared.
 */
export function groupsOf(runs: RunSummary[]): RunGroup[] {
  const groups = new Map<string, RunGroup>();
  const into = (key: string, title: string, about: string | undefined, run: RunSummary) => {
    const group = groups.get(key) ?? { key, title, runs: [] };
    if (about && !group.about) group.about = about;
    group.runs.push(run);
    groups.set(key, group);
  };
  for (const run of runs) if (!run.series) into(`company:${run.company}`, run.companyName, run.companyIs, run);
  for (const run of runs) if (run.series) into(`series:${run.series.title}`, run.series.title, run.series.about, run);
  for (const group of groups.values()) if (group.key.startsWith('series:')) group.runs.sort((a, b) => (a.usd ?? 0) - (b.usd ?? 0));
  return [...groups.values()];
}
