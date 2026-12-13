import fs from 'node:fs';
import path from 'node:path';
import { loadCompany } from '../src/company/load.ts';
import type { Company } from '../src/company/types.ts';
import { CostLog } from '../src/cost/log.ts';
import { MODELS, estimateJob } from '../src/cost/estimate.ts';
import { comparison } from '../examples/game-studio/requests.ts';
import { capFor, shortName } from '../src/record/compare.ts';
import { EXAMPLES, rebuildIndex, recordReal, save } from '../src/record/site-runs.ts';
import { readRequest } from '../src/request/read.ts';
import { fileStore } from '../src/store/files.ts';
import { minutesAndSeconds } from '../src/words.ts';
import { workspaceFor } from '../src/workspace/paths.ts';

/**
 * Records one request once with each model, for the website to set side by side.
 *
 *   npm run compare                       what would be run, and a guess at the cost. Free.
 *   npm run compare -- --yes --limit 3    runs it. --limit is the most the whole comparison
 *                                         may spend, in dollars, and --yes is the approval.
 *   ... --only opus                       only the models whose id contains this. Repeat
 *                                         the flag to name more than one.
 *
 * The models run cheapest first, so a fault shows up before the dear ones are paid for. Each
 * run may spend up to twice its estimate, and less when less of the limit is left. A model
 * whose usual cost would not fit in what is left is not started. No pictures are made and
 * no team searches.
 *
 * The recordings are saved beside the others in site/public/runs/. Nothing is published
 * until they are committed, which is a person's decision after reading them.
 */

const EXAMPLE = 'game-studio';

const valuesAfter = (flag: string) => process.argv.flatMap((arg, at) => (arg === flag ? [process.argv[at + 1] ?? ''] : arg.startsWith(`${flag}=`) ? [arg.slice(flag.length + 1)] : [])).filter(Boolean);
const dollars = (usd: number) => `$${usd.toFixed(2)}`;

const base = await loadCompany(path.join(EXAMPLES, EXAMPLE, 'company.ts'));
const reading = readRequest(comparison.request, base);
if (!reading.ok) throw new Error(reading.problem);
const { steps } = reading;
const SERIES = { title: 'One request, each model', about: `"${comparison.label}" asked of ${base.name} once with each model. It is one run each, so some of the difference is chance.` };

const only = valuesAfter('--only');
const models = MODELS.filter((model) => only.length === 0 || only.some((part) => model.id.includes(part)));
if (models.length === 0) throw new Error(`No model has an id containing ${only.map((part) => `"${part}"`).join(' or ')}. The models are ${MODELS.map((m) => m.id).join(', ')}.`);
const planned = models.map((model) => ({ ...model, estimate: estimateJob({ company: base, steps, model: model.id }).usd }));
const usual = planned.reduce((sum, model) => sum + model.estimate, 0);

const spentThisMonth = () => new CostLog(fileStore(workspaceFor(base, 'real'))).spentInMonth(new Date());
const monthLeft = () => Math.max(0, base.budget.perMonthUsd - spentThisMonth());

console.log(`${base.name}: "${comparison.request}"`);
console.log(`Teams: ${steps.map((step) => base.teams.find((team) => team.id === step.team)?.name ?? step.team).join(', then ')}.\n`);
for (const model of planned) console.log(`  ${model.name.padEnd(18)} usually about ${dollars(model.estimate)}, held to ${dollars(capFor(model.estimate, Infinity) ?? 0)} at most`);
console.log(`\nUsually about ${dollars(usual)} in all. The guesses come from what Haiku wrote, and the other models may write more.`);
console.log(`${base.name} has ${dollars(monthLeft())} left of its ${dollars(base.budget.perMonthUsd)} for this month. A run stops if it reaches that.`);

const limitText = valuesAfter('--limit')[0];
if (!process.argv.includes('--yes')) {
  console.log('\nNothing was run. To run it: npm run compare -- --yes --limit <the most to spend, in dollars>');
} else {
  const limit = Number(limitText);
  if (!limitText || !Number.isFinite(limit) || limit <= 0) throw new Error('Say the most the comparison may spend, in dollars, as in --limit 3. Nothing was run or spent.');
  if (fs.existsSync('.env')) process.loadEnvFile('.env');
  if (!process.env['ANTHROPIC_API_KEY']) throw new Error('This needs ANTHROPIC_API_KEY. Copy .env.example to .env and put the key there, or save one in the app with npm start.');

  let spent = 0;
  console.log(`\nRunning, with ${dollars(limit)} as the most to spend in all.`);
  for (const model of planned) {
    const cap = capFor(model.estimate, Math.min(limit - spent, monthLeft()));
    if (cap === null) {
      console.log(`\n${model.name}: not run. It usually costs about ${dollars(model.estimate)}, and ${dollars(Math.max(0, Math.min(limit - spent, monthLeft())))} is left.`);
      continue;
    }
    console.log(`\n${model.name}: running, held to ${dollars(cap)}.`);
    const company: Company = { ...base, model: model.id, budget: { ...base.budget, perJobUsd: cap } };
    const recording = await recordReal({
      example: EXAMPLE,
      company,
      summary: { id: `${EXAMPLE}--${comparison.id}--${shortName(model.id)}`, label: model.name, request: comparison.request, series: SERIES },
      approvedBy: `command line (compare --yes --limit ${limitText})`,
    });
    save(recording);
    spent += recording.job.usd;
    const seconds = (Date.parse(recording.job.finishedAt) - Date.parse(recording.job.startedAt)) / 1000;
    console.log(`  ended as ${recording.job.status} in ${minutesAndSeconds(seconds)}, $${recording.job.usd.toFixed(4)}. ${dollars(Math.max(0, limit - spent))} of the limit is left.`);
    // A run that did not finish is a sign the next, dearer model will not either.
    if (recording.job.status === 'failed') {
      console.log(`  Stopping here, so the dearer models are not paid for while something is wrong. ${recording.job.reason ?? ''}`);
      break;
    }
  }
  console.log(`\nSpent $${spent.toFixed(4)} in all, by cubby's count. The Claude Console is the record of what was billed.`);
  console.log('The recordings are in site/public/runs/. They reach the website only when they are committed.');
}

await rebuildIndex();
