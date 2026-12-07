import type { Approval } from '../approvals/gate.ts';
import type { CostEntry } from '../cost/log.ts';
import type { Stamped } from '../events.ts';
import type { JobRecord } from '../job/run.ts';
import type { Work } from '../job/work-file.ts';

/**
 * Where a company's output is kept. The engine only ever talks to this interface, so the
 * same code runs where there are files (Node, with store/files.ts) and where there are none
 * (a browser tab or a test, with store/memory.ts).
 */
export interface Store {
  appendCost(entry: CostEntry): void;
  costs(): CostEntry[];

  loadApprovals(): Approval[];
  saveApprovals(all: Approval[]): void;

  /** Saves a piece of work and returns where it went, as a path. */
  saveWork(work: Work): string;
  /** Saves a file that belongs with a team's work, such as a generated image, and returns its path. */
  saveAsset(team: string, name: string, bytes: Uint8Array): string;
  appendEvent(job: string, event: Stamped): void;
  saveJob(record: JobRecord): void;
}
