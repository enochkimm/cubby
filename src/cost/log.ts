import type { Phase } from '../model/types.ts';
import type { Store } from '../store/types.ts';

/** One model call. */
export interface CostEntry {
  /** ISO timestamp. */
  at: string;
  job: string;
  team: string;
  member: string;
  /** What the call was for. "image" is a generated picture rather than a model reply. */
  phase: Phase | 'image';
  model: string;
  inputTokens: number;
  outputTokens: number;
  /** Web searches the call was charged for, when it made any. Their fee is part of `usd`. */
  searches?: number;
  usd: number;
  /** "simulated" entries come from demo runs: priced as a real call would be, but nothing was charged. */
  billing: 'real' | 'simulated';
}

/** The cost log: every model call, appended as it finishes, and the sums the caps are checked against. */
export class CostLog {
  private readonly store: Pick<Store, 'appendCost' | 'costs'>;

  constructor(store: Pick<Store, 'appendCost' | 'costs'>) {
    this.store = store;
  }

  record(entry: CostEntry): void {
    this.store.appendCost(entry);
  }

  entries(): CostEntry[] {
    return this.store.costs();
  }

  spentOnJob(job: string): number {
    return sum(this.entries().filter((e) => e.job === job));
  }

  /** Spending in the calendar month (UTC) that `now` falls in. */
  spentInMonth(now: Date): number {
    const month = now.toISOString().slice(0, 7);
    return sum(this.entries().filter((e) => e.at.startsWith(month)));
  }
}

function sum(entries: CostEntry[]): number {
  return entries.reduce((total, e) => total + e.usd, 0);
}
