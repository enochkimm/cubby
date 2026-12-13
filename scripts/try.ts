import fs from 'node:fs';
import path from 'node:path';
import { loadCompany } from '../src/company/load.ts';
import { coordinatorOf } from '../src/company/roles.ts';
import { estimateJob } from '../src/cost/estimate.ts';
import { LocalRuns } from '../src/local/runs.ts';
import type { Followed } from '../src/local/runs.ts';
import { anthropicModel } from '../src/model/anthropic.ts';
import { readRequest } from '../src/request/read.ts';

/**
 * Runs a list of requests one after another and says what became of each: which teams took
 * it, how it ended, and what it cost. It is for trying cubby on kinds of request it has not
 * met, which is how the faults that tests with stand-ins miss get found.
 *
 *   npm run try                      how each request in scripts/variety.txt would be read. Free.
 *   npm run try -- --yes             runs them with a real model. This spends money, within
 *                                    each company's cost caps, and --yes is the approval for it.
 *   npm run try -- my-requests.txt   the same, for another list.
 *
 * Each run is kept as the local app keeps its own, so `npm start` lists them under "Your
 * runs" to be watched and read. No pictures are made.
 */

const EXAMPLES = 'examples';
const listFile = process.argv.slice(2).find((arg) => !arg.startsWith('--')) ?? 'scripts/variety.txt';
const real = process.argv.includes('--yes');

const lines = fs
  .readFileSync(listFile, 'utf8')
  .split('\n')
  .map((line) => line.trim())
  .filter((line) => line && !line.startsWith('#'));
const asked = lines.map((line) => {
  const bar = line.indexOf('|');
  if (bar < 1) throw new Error(`Each line of ${listFile} has to be "example company | request". This one is not: ${line}`);
  return { company: line.slice(0, bar).trim(), request: line.slice(bar + 1).trim() };
});

const names = [...new Set(asked.map((entry) => entry.company))];
const offers = await Promise.all(names.map(async (name) => ({ id: name, company: await loadCompany(path.join(EXAMPLES, name, 'company.ts')), presets: [] })));
const offerFor = (name: string) => {
  const offer = offers.find((o) => o.id === name);
  if (!offer) throw new Error(`There is no example company called "${name}".`);
  return offer;
};
const nameIn = (company: (typeof offers)[number]['company'], id: string) => company.teams.find((team) => team.id === id)?.name ?? id;

if (real) {
  if (fs.existsSync('.env')) process.loadEnvFile('.env');
  if (!process.env['ANTHROPIC_API_KEY']) throw new Error('Running these needs ANTHROPIC_API_KEY. Copy .env.example to .env and put the key there, or save one in the app with npm start.');
}

const runs = new LocalRuns({ offers, workspace: 'workspace', model: () => anthropicModel() });
let total = 0;
let most = 0;

for (const [index, { company: name, request }] of asked.entries()) {
  const { company } = offerFor(name);
  console.log(`\n${index + 1}. ${company.name}: "${request}"`);
  const reading = readRequest(request, company);
  if (!reading.ok) {
    console.log(`   Refused before anything is spent: ${reading.problem}`);
    continue;
  }
  const chooser = reading.route === 'default' ? coordinatorOf(company)?.member.name : undefined;
  const upTo = estimateJob({ company, steps: reading.steps }).usd;
  most += Math.min(upTo, company.budget.perJobUsd);
  console.log(
    chooser
      ? `   Names no team, so ${chooser} will choose. With every team it would cost about $${upTo.toFixed(2)}.`
      : `   Read as: ${reading.steps.map((step) => nameIn(company, step.team)).join(', then ')}. About $${upTo.toFixed(2)}.`,
  );
  if (!real) continue;

  const id = runs.start(name, request);
  const told = await new Promise<Followed[]>((resolve) => {
    const items: Followed[] = [];
    runs.follow(id, (item) => (item ? items.push(item) : resolve(items)));
  });
  const events = told.map((item) => item.event);
  const routed = events.find((event) => event.type === 'routed');
  const end = events.find((event) => event.type === 'job-finished');
  const worked = events.flatMap((event) => (event.type === 'step-started' ? [nameIn(company, event.team)] : []));
  const searches = events.reduce((n, event) => n + (event.type === 'searched' ? event.queries.length : 0), 0);
  if (routed?.type === 'routed' && routed.route !== 'named') console.log(`   ${routed.by ?? 'The coordinator'} ${routed.route === 'chosen' ? 'chose' : 'could not choose, so it went to'}: ${worked.length > 0 ? '' : '(none started) '}${(routed.steps ?? reading.steps).map((step) => nameIn(company, step.team)).join(', ')}${routed.why ? `. "${routed.why}"` : ''}`);
  if (end?.type === 'job-finished') {
    total += end.usd;
    console.log(`   Ended as ${end.status}${end.reason ? `: ${end.reason}` : ''}`);
    console.log(`   Teams that worked: ${worked.join(', ') || 'none'}. ${searches > 0 ? `${searches} web ${searches === 1 ? 'search' : 'searches'}. ` : ''}Cost $${end.usd.toFixed(4)}.`);
  }
}

console.log(
  real
    ? `\nSpent $${total.toFixed(4)} in all, by cubby's count. Each run is kept in workspace/ and listed in the app (npm start) under "Your runs".`
    : `\nNothing was run. With --yes these would spend at most about $${most.toFixed(2)}, and less wherever the front desk leaves teams out.`,
);
