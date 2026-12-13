import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ApprovalGate } from '../src/approvals/gate.ts';
import { loadCompany } from '../src/company/load.ts';
import { higgsfieldFromEnv } from '../src/images/higgsfield.ts';
import { limitImages } from '../src/images/limit.ts';
import type { LimitedImages } from '../src/images/limit.ts';
import { newJobId } from '../src/job/run.ts';
import { anthropicModel } from '../src/model/anthropic.ts';
import { scriptedModel } from '../src/model/scripted.ts';
import type { Script } from '../src/model/scripted.ts';
import { listed } from '../src/record/listed.ts';
import { makeRecording } from '../src/record/make.ts';
import type { MakeOptions } from '../src/record/make.ts';
import type { Recording } from '../src/recording.ts';
import { fileStore } from '../src/store/files.ts';
import { localDay } from '../src/time.ts';
import { memoryStore } from '../src/store/memory.ts';
import { workspaceFor } from '../src/workspace/paths.ts';

/**
 * Saves runs as files the website can replay, one JSON file per run in site/public/runs/.
 *
 *   npm run record                 the scripted demo of each example. Free, and the same on
 *                                  every machine: the clock and the job id are fixed.
 *   npm run record -- --real --yes each example's preset requests (examples/<name>/requests.ts),
 *                                  run once with a real model. This spends money, within the
 *                                  company's cost caps, and --yes is the approval for it.
 *   ... --images 4                 with HF_CREDENTIALS set, also make the images the Design
 *                                  team briefs, at most this many across the whole recording.
 *                                  Without the flag no image is made, whatever keys are set.
 *   ... --only store-page          record only the preset requests whose id contains this,
 *                                  to redo one run without paying for the rest. Repeat the
 *                                  flag to name more than one.
 *
 * Scripted recordings are rebuilt on every build. Real recordings are made by hand and
 * committed; nothing on the website can start one. Pictures are copied into
 * site/public/runs/<recording>/ so the site serves its own copy.
 */

const EXAMPLES = 'examples';
const OUT = 'site/public/runs';

interface Preset {
  id: string;
  label: string;
  request: string;
}

async function importFrom<T>(file: string): Promise<T> {
  return (await import(pathToFileURL(path.resolve(file)).href)) as T;
}

function fixedClock(): () => Date {
  // Midday UTC falls on the same calendar day in almost every time zone.
  let time = Date.parse('2026-01-05T12:00:00Z');
  return () => new Date((time += 2000));
}

type RunOptions = Omit<MakeOptions, 'pictures'>;

/** Records one run for the website, with its pictures copied into a folder beside it. */
async function record(options: RunOptions): Promise<Recording> {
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

function save(recording: Recording): void {
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, `${recording.summary.id}.json`), `${JSON.stringify(recording, null, 1)}\n`);
  const searches = recording.costs.reduce((n, cost) => n + (cost.searches ?? 0), 0);
  const searched = searches > 0 ? `, ${searches} ${searches === 1 ? 'search' : 'searches'}` : '';
  console.log(`  recorded ${recording.summary.id}: ${recording.events.length} events, ${recording.work.length} pieces of work${searched}, $${recording.job.usd.toFixed(4)}`);
}

async function recordScripted(name: string): Promise<void> {
  const company = await loadCompany(path.join(EXAMPLES, name, 'company.ts'));
  const demo = await importFrom<{ request: string; script: Script; label?: string }>(path.join(EXAMPLES, name, 'demo.ts'));
  // The scripted demo needs no files: it runs in memory and only the recording is written.
  const store = memoryStore();
  save(
    await record({
      company,
      summary: { id: `${name}--demo`, company: name, companyName: company.name, label: demo.label ?? 'Scripted demo', request: demo.request, source: { kind: 'scripted' } },
      model: scriptedModel(demo.script),
      store,
      work: { read: (file) => store.work.get(file) ?? '', path: (file) => file, bytes: (file) => store.assets.get(file) ?? new Uint8Array() },
      jobId: `demo-${name}`,
      now: fixedClock(),
    }),
  );
}

async function recordReal(name: string, images: LimitedImages | undefined, only: string[]): Promise<number> {
  const presetFile = path.join(EXAMPLES, name, 'requests.ts');
  if (!fs.existsSync(presetFile)) return 0;
  const company = await loadCompany(path.join(EXAMPLES, name, 'company.ts'));
  const all = (await importFrom<{ requests: Preset[] }>(presetFile)).requests;
  const requests = only.length > 0 ? all.filter((preset) => only.some((part) => preset.id.includes(part))) : all;
  if (requests.length === 0) return 0;

  // Real runs use the company's real workspace, so they count against its monthly cap.
  const workspace = workspaceFor(company, 'real');
  const store = fileStore(workspace);
  const gate = new ApprovalGate(store);
  for (const preset of requests) {
    const jobId = newJobId(preset.request, new Date());
    const approval = gate.ask({ kind: 'run', job: jobId, what: preset.request, usd: company.budget.perJobUsd });
    gate.decide(approval.id, 'approved', 'command line (record --real --yes)');
    save(
      await record({
        company,
        summary: {
          id: `${name}--${preset.id}`,
          company: name,
          companyName: company.name,
          label: preset.label,
          request: preset.request,
          source: { kind: 'model', model: company.model, recordedOn: localDay(new Date()) },
        },
        model: anthropicModel(),
        store,
        work: {
          read: (file) => fs.readFileSync(file, 'utf8'),
          path: (file) => path.relative(workspace.root, file).split(path.sep).join('/'),
          bytes: (file) => fs.readFileSync(file),
        },
        ...(images ? { images } : {}),
        jobId,
        runApproval: approval.id,
      }),
    );
  }
  return requests.length;
}

/** The number after a flag, as in `--images 4` or `--images=4`. */
function numberAfter(flag: string): number | undefined {
  const at = process.argv.findIndex((arg) => arg === flag || arg.startsWith(`${flag}=`));
  if (at < 0) return undefined;
  const value = Number(process.argv[at]?.includes('=') ? process.argv[at]?.split('=')[1] : process.argv[at + 1]);
  if (!Number.isInteger(value) || value < 0) throw new Error(`${flag} needs a whole number, such as ${flag} 4.`);
  return value;
}

/** Every value given for a flag that may be repeated, as in `--only a --only=b`. */
function valuesAfter(flag: string): string[] {
  return process.argv.flatMap((arg, at) => (arg === flag ? [process.argv[at + 1] ?? ''] : arg.startsWith(`${flag}=`) ? [arg.slice(flag.length + 1)] : [])).filter(Boolean);
}

const real = process.argv.includes('--real');
const names = fs.readdirSync(EXAMPLES).filter((d) => fs.existsSync(path.join(EXAMPLES, d, 'demo.ts')));

if (real) {
  if (fs.existsSync('.env')) process.loadEnvFile('.env');
  if (!process.env['ANTHROPIC_API_KEY']) throw new Error('Recording real runs needs ANTHROPIC_API_KEY. Copy .env.example to .env and put the key there.');
  if (!process.argv.includes('--yes')) {
    throw new Error('Recording real runs spends money, up to each company\'s per-job cap for every preset request. Add --yes to approve that.');
  }

  // Images are a second, separate approval: a key alone never turns them on here.
  const imageLimit = numberAfter('--images');
  const maker = imageLimit ? higgsfieldFromEnv() : undefined;
  if (imageLimit && !maker) throw new Error('--images needs HF_CREDENTIALS. Put it in .env as key-id:key-secret.');
  const images = maker && imageLimit ? limitImages(maker, imageLimit) : undefined;
  console.log(images ? `Images are on: at most ${imageLimit}, at about $${images.usdEach.toFixed(2)} each.` : 'Images are off. Add --images <how many> to make them.');

  const only = valuesAfter('--only');
  let recorded = 0;
  for (const name of names) recorded += await recordReal(name, images, only);
  if (only.length > 0 && recorded === 0) throw new Error(`No preset request has an id containing ${only.map((part) => `"${part}"`).join(' or ')}. Nothing was run or spent.`);

  if (images) {
    console.log(
      `Images: ${images.made()} requested of ${imageLimit} allowed, about $${(images.made() * images.usdEach).toFixed(2)} at the expected price. ` +
        'The API does not report what a request cost; the exact figure is on your Higgsfield usage page.',
    );
  }
} else {
  for (const name of names) await recordScripted(name);
}

// Each example company's tagline as it is now, for recordings made before it had one.
const taglines = new Map<string, string | undefined>();
for (const name of names) taglines.set(name, (await loadCompany(path.join(EXAMPLES, name, 'company.ts'))).tagline);

// The list the website reads. It is rebuilt from every recording on disk, so real recordings
// made earlier stay listed when only the scripted ones are refreshed. Model-written runs come first.
const summaries = fs
  .readdirSync(OUT)
  .filter((file) => file.endsWith('.json') && file !== 'index.json')
  .map((file) => JSON.parse(fs.readFileSync(path.join(OUT, file), 'utf8')) as Recording)
  .map((recording) => listed(recording, taglines.get(recording.summary.company)))
  .sort((a, b) => Number(a.source.kind === 'scripted') - Number(b.source.kind === 'scripted') || a.id.localeCompare(b.id));
fs.writeFileSync(path.join(OUT, 'index.json'), `${JSON.stringify(summaries, null, 1)}\n`);
