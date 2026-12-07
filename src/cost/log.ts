import fs from 'node:fs';
import path from 'node:path';
import type { Phase } from '../model/types.ts';

/** One model call. */
export interface CostEntry {
  /** ISO timestamp. */
  at: string;
  job: string;
  team: string;
  member: string;
  phase: Phase;
  model: string;
  inputTokens: number;
  outputTokens: number;
  usd: number;
  /** "simulated" entries come from demo runs: priced as a real call would be, but nothing was charged. */
  billing: 'real' | 'simulated';
}

/**
 * The cost log: one JSON object per line, appended as each call finishes. An append-only text
 * file survives a crash mid-job with every finished call still recorded, and can be read with
 * any tool.
 */
export class CostLog {
  private readonly file: string;

  constructor(file: string) {
    this.file = file;
  }

  record(entry: CostEntry): void {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.appendFileSync(this.file, `${JSON.stringify(entry)}\n`);
  }

  entries(): CostEntry[] {
    if (!fs.existsSync(this.file)) return [];
    return fs
      .readFileSync(this.file, 'utf8')
      .split('\n')
      .filter((line) => line.trim())
      .map((line) => JSON.parse(line) as CostEntry);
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
