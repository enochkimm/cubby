import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ApprovalGate } from '../approvals/gate.ts';
import { loadCompany } from '../company/load.ts';
import type { Company } from '../company/types.ts';
import type { LimitedImages } from '../images/limit.ts';
import { newJobId } from '../job/run.ts';
import { anthropicModel } from '../model/anthropic.ts';
import type { Model } from '../model/types.ts';
import type { Recording, RunSummary } from '../recording.ts';
import { fileStore } from '../store/files.ts';
import { localDay } from '../time.ts';
import { workspaceFor } from '../workspace/paths.ts';
import { listed } from './listed.ts';
import { makeRecording } from './make.ts';
import type { MakeOptions } from './make.ts';

/**
 * The recordings the website replays: one JSON file per run in site/public/runs/, each
 * run's pictures in a folder beside it, and index.json listing them all. The scripts that
 * make recordings share what is here, so every recording is saved and listed the same way.
 */

export const EXAMPLES = 'examples';
export const OUT = 'site/public/runs';

/** Records one run for the website, with its pictures copied into a folder beside it. */
export async function record(options: Omit<MakeOptions, 'pictures'>): Promise<Recording> {
  const { id } = options.summary;
  let recording: Recording;
  try {
    recording = await makeRecording({ ...options, pictures: { folder: path.join(OUT, id), as: (name) => `${id}/${name}` } });
  } catch (error) {
    throw new Error(`${id}: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
  if (recording.job.status !== 'done') console.warn(`  ${id} ended as "${recording.job.status}". ${recording.job.reason ?? ''} It is recorded as it happened.`);
  return recording;
}

export function save(recording: Recording): void {
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, `${recording.summary.id}.json`), `${JSON.stringify(recording, null, 1)}\n`);
  const searches = recording.costs.reduce((n, cost) => n + (cost.searches ?? 0), 0);
  const searched = searches > 0 ? `, ${searches} ${searches === 1 ? 'search' : 'searches'}` : '';
  console.log(`  recorded ${recording.summary.id}: ${recording.events.length} events, ${recording.work.length} pieces of work${searched}, $${recording.job.usd.toFixed(4)}`);
}

interface RealRun {
  /** The example's folder name. */
  example: string;
  /** The company to run as, which may be the example's with another model or limit. */
  company: Company;
  /** The recording's id, label and anything else its summary should say besides what is filled in here. */
  summary: Pick<RunSummary, 'id' | 'label' | 'request'> & Partial<RunSummary>;
  images?: LimitedImages;
  /** Who approved the spending, for the record kept with the job. */
  approvedBy: string;
  /** The model to ask, when it is not Anthropic's, and the folder the company's workspace is under. Tests set both. */
  model?: Model;
  workspace?: string;
}

/**
 * Runs one request with a real model and records it. The run uses the company's real
 * workspace, so it counts against the company's limit for the month, and its spending is
 * approved in the same record a run started any other way would use.
 */
export async function recordReal({ example, company, summary, images, approvedBy, model = anthropicModel(), workspace: root }: RealRun): Promise<Recording> {
  const workspace = workspaceFor(company, 'real', root);
  const store = fileStore(workspace);
  const gate = new ApprovalGate(store);
  const jobId = newJobId(summary.request, new Date());
  const approval = gate.ask({ kind: 'run', job: jobId, what: summary.request, usd: company.budget.perJobUsd });
  gate.decide(approval.id, 'approved', approvedBy);
  return record({
    company,
    summary: { company: example, companyName: company.name, source: { kind: 'model', model: company.model, recordedOn: localDay(new Date()) }, ...summary },
    model,
    store,
    work: {
      read: (file) => fs.readFileSync(file, 'utf8'),
      path: (file) => path.relative(workspace.root, file).split(path.sep).join('/'),
      bytes: (file) => fs.readFileSync(file),
    },
    ...(images ? { images } : {}),
    jobId,
    runApproval: approval.id,
  });
}

/** Where a run goes in the list: model-written runs, then a request run on several models, then scripted demos. */
const rank = (run: RunSummary) => (run.source.kind === 'scripted' ? 2 : run.series ? 1 : 0);

/**
 * Rewrites the list the website reads from every recording on disk, so recordings made
 * earlier stay listed when only some are refreshed. Each is listed with its company's
 * tagline as it is now, for recordings made before it had one.
 *
 * Within each kind, runs keep the order of their company's requests file, which is the
 * order its author chose to show them in. The first in the list is the run the site opens on.
 */
export async function rebuildIndex(): Promise<void> {
  const taglines = new Map<string, string | undefined>();
  const place = new Map<string, number>();
  // The line picked from each run to show beside it, which its requests file holds.
  const quotes = new Map<string, string>();
  for (const name of fs.readdirSync(EXAMPLES).sort()) {
    const file = path.join(EXAMPLES, name, 'company.ts');
    if (fs.existsSync(file)) taglines.set(name, (await loadCompany(file)).tagline);
    const presets = path.join(EXAMPLES, name, 'requests.ts');
    if (!fs.existsSync(presets)) continue;
    const { requests = [] } = (await import(pathToFileURL(path.resolve(presets)).href)) as { requests?: { id: string; quote?: string }[] };
    for (const preset of requests) {
      place.set(`${name}--${preset.id}`, place.size);
      if (preset.quote) quotes.set(`${name}--${preset.id}`, preset.quote);
    }
  }
  // A recording of a request that is no longer in its file goes after those that are.
  const placeOf = (run: RunSummary) => place.get(run.id) ?? place.size;
  const summaries = fs
    .readdirSync(OUT)
    .filter((file) => file.endsWith('.json') && file !== 'index.json')
    .map((file) => JSON.parse(fs.readFileSync(path.join(OUT, file), 'utf8')) as Recording)
    .map((recording) => listed(recording, taglines.get(recording.summary.company)))
    .map((run) => {
      const quote = quotes.get(run.id);
      return quote ? { ...run, quote } : run;
    })
    .sort((a, b) => rank(a) - rank(b) || placeOf(a) - placeOf(b) || a.id.localeCompare(b.id));
  fs.writeFileSync(path.join(OUT, 'index.json'), `${JSON.stringify(summaries, null, 1)}
`);
}
