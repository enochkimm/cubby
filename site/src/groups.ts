import type { RunSummary } from '../../src/recording.ts';

/** One thing to choose in a company's list: a run, or one request that was run on several models. */
export type Choice = { kind: 'run'; run: RunSummary } | { kind: 'models'; series: string; label: string; runs: RunSummary[] };

export interface RunGroup {
  key: string;
  title: string;
  /** A line saying what kind of company this is. */
  about?: string;
  choices: Choice[];
}

/**
 * Recorded runs sorted into what a visitor chooses from. Runs are grouped by the company they
 * were asked of, because each company has an office of its own. Runs of one request that
 * differ only in the model that wrote them are one choice in that company's list, cheapest
 * model first, so the request is listed once and the visitor picks the model.
 *
 * A company's scripted demo is left out when the company has a run a model wrote.
 */
export function groupsOf(runs: RunSummary[]): RunGroup[] {
  const groups = new Map<string, RunGroup>();
  for (const run of runs) {
    const group = groups.get(run.company) ?? { key: run.company, title: run.companyName, choices: [] };
    if (run.companyIs && !group.about) group.about = run.companyIs;
    const set = run.series === undefined ? undefined : group.choices.find((choice) => choice.kind === 'models' && choice.series === run.series);
    if (set?.kind === 'models') set.runs.push(run);
    else group.choices.push(run.series === undefined ? { kind: 'run', run } : { kind: 'models', series: run.series, label: run.label, runs: [run] });
    groups.set(run.company, group);
  }
  for (const group of groups.values()) {
    for (const choice of group.choices) if (choice.kind === 'models') choice.runs.sort((a, b) => (a.usd ?? 0) - (b.usd ?? 0));
    // A scripted demo stands in for a real run where there is none. Beside real runs it is
    // one more thing to read past, so it is offered only for a company that has no other.
    const real = group.choices.filter((choice) => choice.kind === 'models' || choice.run.source.kind !== 'scripted');
    if (real.length > 0) group.choices = real;
  }
  return [...groups.values()];
}
