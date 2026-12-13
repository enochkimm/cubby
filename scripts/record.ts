import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadCompany } from '../src/company/load.ts';
import { higgsfieldFromEnv } from '../src/images/higgsfield.ts';
import { limitImages } from '../src/images/limit.ts';
import type { LimitedImages } from '../src/images/limit.ts';
import { scriptedModel } from '../src/model/scripted.ts';
import type { Script } from '../src/model/scripted.ts';
import { EXAMPLES, rebuildIndex, record, recordReal, save } from '../src/record/site-runs.ts';
import { memoryStore } from '../src/store/memory.ts';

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

async function recordPresets(name: string, images: LimitedImages | undefined, only: string[]): Promise<number> {
  const presetFile = path.join(EXAMPLES, name, 'requests.ts');
  if (!fs.existsSync(presetFile)) return 0;
  const company = await loadCompany(path.join(EXAMPLES, name, 'company.ts'));
  const all = (await importFrom<{ requests: Preset[] }>(presetFile)).requests;
  const requests = only.length > 0 ? all.filter((preset) => only.some((part) => preset.id.includes(part))) : all;
  for (const preset of requests) {
    save(await recordReal({ example: name, company, summary: { id: `${name}--${preset.id}`, label: preset.label, request: preset.request }, ...(images ? { images } : {}), approvedBy: 'command line (record --real --yes)' }));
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
  for (const name of names) recorded += await recordPresets(name, images, only);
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
