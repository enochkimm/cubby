import type { Approval } from './approvals/gate.ts';
import type { Company } from './company/types.ts';
import type { CostEntry } from './cost/log.ts';
import type { Stamped } from './events.ts';
import type { JobRecord } from './job/run.ts';

/** One saved piece of work, with its text, as the website shows it. */
export interface RecordedWork {
  /** Path inside the workspace, such as work/design/2026-01-05-concept.md. */
  file: string;
  team: string;
  title: string;
  status: 'done' | 'blocked';
  markdown: string;
}

/**
 * A finished job with everything needed to show it again: the company, every event in order,
 * the work, the costs and the approvals. The website replays demo runs from files in this
 * shape, so the hosted site needs no server and no key.
 */
export interface Recording {
  company: Company;
  job: JobRecord;
  events: Stamped[];
  work: RecordedWork[];
  costs: CostEntry[];
  approvals: Approval[];
}
