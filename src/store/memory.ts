import type { Approval } from '../approvals/gate.ts';
import type { CostEntry } from '../cost/log.ts';
import type { Stamped } from '../events.ts';
import type { JobRecord } from '../job/run.ts';
import { workFile } from '../job/work-file.ts';
import type { Store } from './types.ts';

/** A store that can also be read back, which is how a browser tab shows what a run produced. */
export interface MemoryStore extends Store {
  /** Saved work, by path. */
  work: Map<string, string>;
  events: Stamped[];
  jobs: JobRecord[];
}

/**
 * Keeps everything in memory. Nothing is written anywhere, and it is gone when the page or
 * the test ends. Used for runs in a visitor's browser and by the tests.
 */
export function memoryStore(): MemoryStore {
  const costs: CostEntry[] = [];
  let approvals: Approval[] = [];
  const work = new Map<string, string>();
  const events: Stamped[] = [];
  const jobs: JobRecord[] = [];

  return {
    work,
    events,
    jobs,
    appendCost: (entry) => void costs.push(entry),
    costs: () => [...costs],
    // Copies in and out, so a caller holding the list cannot change the stored one.
    loadApprovals: () => approvals.map((a) => ({ ...a })),
    saveApprovals: (all) => void (approvals = all.map((a) => ({ ...a }))),
    saveWork(item) {
      const { name, text } = workFile(item);
      let file = `work/${item.team}/${name}.md`;
      for (let n = 2; work.has(file); n++) file = `work/${item.team}/${name}-${n}.md`;
      work.set(file, text);
      return file;
    },
    appendEvent: (_job, event) => void events.push(event),
    saveJob: (record) => void jobs.push(record),
  };
}
