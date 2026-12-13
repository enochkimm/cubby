import fs from 'node:fs';
import path from 'node:path';
import { ApprovalGate } from '../approvals/gate.ts';
import type { Company } from '../company/types.ts';
import { CostLog } from '../cost/log.ts';
import type { Stamped } from '../events.ts';
import type { ImageMaker } from '../images/types.ts';
import { runJob } from '../job/run.ts';
import type { Model } from '../model/types.ts';
import type { RecordedAsset, RecordedWork, Recording, RunSummary } from '../recording.ts';
import { readRequest } from '../request/read.ts';
import type { Store } from '../store/types.ts';

export interface MakeOptions {
  company: Company;
  summary: RunSummary;
  model: Model;
  store: Store;
  /** Reads a saved piece of work back, and gives its path as the website should show it. */
  work: { read: (file: string) => string; path: (file: string) => string; bytes: (file: string) => Uint8Array };
  /** Where a copy of each picture goes, and what the recording calls it. */
  pictures: { folder: string; as: (name: string) => string };
  images?: ImageMaker;
  jobId: string;
  now?: () => Date;
  runApproval?: string;
  /** Told each event as it happens, with the piece of work when the event is one being saved. */
  onEvent?: (event: Stamped, saved?: RecordedWork) => void;
}

/**
 * Runs a job and returns everything needed to show it again: the company, every event in
 * order, the work, the costs and the approvals. The recordings the website replays and the
 * runs the local app keeps are both made here, so they are the same shape.
 *
 * Throws when the request cannot be read. A job that ends badly does not throw: it is
 * recorded as it happened.
 */
export async function makeRecording({ company, summary, model, store, work, pictures, images, jobId, now, runApproval, onEvent }: MakeOptions): Promise<Recording> {
  const reading = readRequest(summary.request, company);
  if (!reading.ok) throw new Error(reading.problem);

  const events: Stamped[] = [];
  const job = await runJob({
    company,
    request: summary.request,
    steps: reading.steps,
    route: reading.route,
    model,
    store,
    ...(images ? { images } : {}),
    id: jobId,
    ...(now ? { now } : {}),
    ...(runApproval ? { runApproval } : {}),
    onEvent: (raw) => {
      // Paths are shown as the website should show them, not as they are on this machine.
      const event = raw.type === 'work-saved' || raw.type === 'image-made' ? { ...raw, file: work.path(raw.file) } : raw;
      events.push(event);
      const saved = raw.type === 'work-saved' ? { file: work.path(raw.file), team: raw.team, title: raw.title, status: raw.status, markdown: work.read(raw.file) } : undefined;
      onEvent?.(event, saved);
    },
  });

  // Each picture gets its own copy beside the recording. A run recorded again starts clean.
  fs.rmSync(pictures.folder, { recursive: true, force: true });
  const assets: RecordedAsset[] = [];
  for (const outcome of job.outcomes) {
    for (const file of outcome.images) {
      const name = path.basename(file);
      fs.mkdirSync(pictures.folder, { recursive: true });
      fs.writeFileSync(path.join(pictures.folder, name), work.bytes(file));
      assets.push({ team: outcome.team, name, file: pictures.as(name) });
    }
  }

  const front = company.teams.find((t) => t.kind === 'front-desk');
  const saved = job.outcomes.map((o) => ({ file: o.file, team: o.team, title: o.title, status: o.status }));
  if (job.summary && front) saved.push({ file: job.summary.file, team: front.id, title: job.summary.title, status: 'done' });

  return {
    summary,
    company,
    job: {
      ...job,
      outcomes: job.outcomes.map((o) => ({ ...o, file: work.path(o.file), images: o.images.map(work.path) })),
      ...(job.summary ? { summary: { ...job.summary, file: work.path(job.summary.file) } } : {}),
    },
    events,
    work: saved.map((w) => ({ ...w, file: work.path(w.file), markdown: work.read(w.file) })),
    assets,
    costs: new CostLog(store).entries().filter((entry) => entry.job === jobId),
    approvals: new ApprovalGate(store).list().filter((approval) => approval.job === jobId),
  };
}
