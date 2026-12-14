import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadCompany } from '../src/company/load.ts';
import type { Company } from '../src/company/types.ts';
import { MODELS, OPENAI_MODELS, estimateJob, isOffered } from '../src/cost/estimate.ts';
import { PROVIDERS, providerOf } from '../src/model/provider.ts';
import { CostLog } from '../src/cost/log.ts';
import { higgsfieldFromEnv } from '../src/images/higgsfield.ts';
import { limitImages } from '../src/images/limit.ts';
import type { LimitedImages } from '../src/images/limit.ts';
import { capFor } from '../src/record/compare.ts';
import { readRequest } from '../src/request/read.ts';
import { scriptedModel } from '../src/model/scripted.ts';
import type { Script } from '../src/model/scripted.ts';
import { EXAMPLES, rebuildIndex, record, recordReal, save } from '../src/record/site-runs.ts';
import { fileStore } from '../src/store/files.ts';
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
 *   ... --only cafe-review         record only the preset requests whose id contains this,
 *                                  to redo one run without paying for the rest. Repeat the
 *                                  flag to name more than one.
 *   ... --model claude-sonnet-5-5  run them all with this model. Without the flag each
 *                                  request runs with the model its entry names, or the
 *                                  company's own. A model that is not the company's needs
 *                                  --limit, since it does not fit the company's per-job cap.
 *   ... --limit 9                  the most the whole recording may spend, in dollars. Each
 *                                  run may then spend up to twice its estimate, and less
 *                                  when less is left of the limit or of the company's month.
 *                                  A run whose usual cost would not fit is not started.
 *
 * Scripted recordings are rebuilt on every build. Real recordings are made by hand and
 * committed; nothing on the website can start one. Pictures are copied into
 * site/public/runs/<recording>/ so the site serves its own copy.
 */

interface Preset {
  id: string;
  label: string;
  request: string;
  /** The model this example is recorded with, when it is not the company's own. */
  model?: string;
}

async function importFrom<T>(file: string): Promise<T> {
  return (await import(pathToFileURL(path.resolve(file)).href)) as T;
}

function fixedClock(): () => Date {
  // Midday UTC falls on the same calendar day in almost every time zone.
  let time = Date.parse('2026-01-05T12:00:00Z');
  return () => new Date((time += 2000));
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

/** What a real recording was asked for beyond the requests themselves. */
interface RealOptions {
  images: LimitedImages | undefined;
  only: string[];
  /** The model to run with, when it is not each company's own. */
  model: string | undefined;
  /** The most the whole recording may spend and what it has spent so far, when a limit was given. */
  budget: { limitUsd: number; spentUsd: number } | undefined;
}

async function recordPresets(name: string, { images, only, model, budget }: RealOptions): Promise<number> {
  const presetFile = path.join(EXAMPLES, name, 'requests.ts');
  if (!fs.existsSync(presetFile)) return 0;
  const base = await loadCompany(path.join(EXAMPLES, name, 'company.ts'));
  const all = (await importFrom<{ requests: Preset[] }>(presetFile)).requests;
  const requests = only.length > 0 ? all.filter((preset) => only.some((part) => preset.id.includes(part))) : all;
  for (const preset of requests) {
    // The command line's choice of model wins, then the example's own, then the company's.
    const chosen = model ?? preset.model;
    if (chosen && !isOffered(chosen)) throw new Error(`${preset.id} asks for "${chosen}", which is not a model with a listed price. Nothing more was run.`);
    let company: Company = chosen ? { ...base, model: chosen } : base;
    // Each maker's models need that maker's key, which is looked for before anything is spent.
    const maker = PROVIDERS[providerOf(company.model)];
    if (!process.env[maker.keyName]) throw new Error(`${preset.id} is recorded with ${company.model}, which needs ${maker.keyName}. Copy .env.example to .env and put the key there. Nothing more was run.`);
    // A dearer model does not fit the company's per-job cap, so it is only run under a limit for the whole recording.
    if (company.model !== base.model && !budget) throw new Error(`${preset.id} is recorded with ${company.model}, which needs --limit: say the most the whole recording may spend, in dollars. Nothing more was run.`);
    if (budget) {
      // With a limit for the whole recording, each run is held to twice what it usually costs,
      // and to what is left of the limit and of the company's month when that is less.
      const reading = readRequest(preset.request, company);
      if (!reading.ok) throw new Error(`${preset.id}: ${reading.problem}`);
      const usual = estimateJob({ company, steps: reading.steps, model: company.model }).usd;
      const monthLeft = Math.max(0, company.budget.perMonthUsd - new CostLog(fileStore(workspaceFor(company, 'real'))).spentInMonth(new Date()));
      const left = Math.min(budget.limitUsd - budget.spentUsd, monthLeft);
      const cap = capFor(usual, left);
      if (cap === null) {
        const why = monthLeft < budget.limitUsd - budget.spentUsd ? `${company.name} has $${monthLeft.toFixed(2)} left of its month` : `$${Math.max(0, left).toFixed(2)} is left of the limit`;
        console.log(`  ${name}--${preset.id}: not run. It usually costs about $${usual.toFixed(2)}, and ${why}.`);
        continue;
      }
      console.log(`  ${name}--${preset.id}: running with ${company.model}, held to $${cap.toFixed(2)}.`);
      company = { ...company, budget: { ...company.budget, perJobUsd: cap } };
    }
    const recording = await recordReal({ example: name, company, summary: { id: `${name}--${preset.id}`, label: preset.label, request: preset.request }, ...(images ? { images } : {}), approvedBy: 'command line (record --real --yes)' });
    save(recording);
    if (budget) budget.spentUsd += recording.job.usd;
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
  const model = valuesAfter('--model')[0];
  if (model && !isOffered(model)) throw new Error(`"${model}" is not a model with a listed price. The models are ${[...MODELS, ...OPENAI_MODELS].map((m) => m.id).join(', ')}. Nothing was run or spent.`);
  const limitText = valuesAfter('--limit')[0];
  const limitUsd = Number(limitText);
  if (limitText && !(Number.isFinite(limitUsd) && limitUsd > 0)) throw new Error('--limit is the most the recording may spend, in dollars, as in --limit 9. Nothing was run or spent.');
  const budget = limitText ? { limitUsd, spentUsd: 0 } : undefined;

  let recorded = 0;
  for (const name of names) recorded += await recordPresets(name, { images, only, model, budget });
  if (budget) console.log(`Spent $${budget.spentUsd.toFixed(4)} of the $${limitUsd.toFixed(2)} limit, by cubby's count. The Claude Console is the record of what was billed.`);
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

await rebuildIndex();
