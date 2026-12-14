import type { Approval } from './approvals/gate.ts';
import type { Company } from './company/types.ts';
import type { CostEntry } from './cost/log.ts';
import type { JobStatus, Stamped } from './events.ts';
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

/** A picture made during the run and saved beside the recording. */
export interface RecordedAsset {
  team: string;
  /** The file name the work links to, as in `![…](<./name>)`. */
  name: string;
  /** Where the copy is kept, relative to the folder of recordings. */
  file: string;
}

/**
 * Where a recording's words came from. The website shows this beside every run, so a visitor
 * always knows whether they are reading a model's work or lines written for a demo.
 */
export type RunSource = { kind: 'scripted' } | { kind: 'model'; model: string; recordedOn: string };

/** The few facts about a recording that the website needs to list it. */
export interface RunSummary {
  /** File name without the extension, such as game-studio--demo. */
  id: string;
  /** The example's folder name, such as game-studio. */
  company: string;
  /** The company's name as its file gives it, for showing to a visitor. */
  companyName: string;
  label: string;
  request: string;
  source: RunSource;
  /**
   * Set on runs of one request that differ only in the model that wrote them, and the same
   * on each, so a list can offer the request once with a choice of model.
   */
  series?: string;
  /** What kind of company the run belongs to, in a few words. Filled in for a list of runs, like the counts below. */
  companyIs?: string;
  /** True for a run the local app made and keeps on this computer, as opposed to one that ships with the site. */
  local?: boolean;
  /**
   * How the job ended, how many teams worked on it, and how many web searches and pictures
   * it made. Only in a list of runs, where they are filled in from each recording, so a
   * visitor can see what a run holds before choosing one.
   */
  status?: JobStatus;
  teams?: number;
  searches?: number;
  /** How long the job took when it was run, in seconds. A replay goes at its own pace. */
  seconds?: number;
  /** What the job cost, by cubby's count. */
  usd?: number;
  /** One line from the run's own work, word for word, for a list to show beside it. */
  quote?: string;
  pictures?: number;
}

/**
 * A finished job with everything needed to show it again: the company, every event in order,
 * the work, the costs and the approvals. The website replays runs from files in this shape,
 * so the hosted site needs no server and no key.
 */
export interface Recording {
  summary: RunSummary;
  company: Company;
  job: JobRecord;
  events: Stamped[];
  work: RecordedWork[];
  /** Pictures the work links to. They are files in the repository, never links to where they were generated. */
  assets: RecordedAsset[];
  costs: CostEntry[];
  approvals: Approval[];
}
