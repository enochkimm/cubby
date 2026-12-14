import fs from 'node:fs';
import readline from 'node:readline/promises';
import { ApprovalGate } from '../approvals/gate.ts';
import { loadCompany } from '../company/load.ts';
import { CostLog } from '../cost/log.ts';
import { SEARCH_USD, isKnownModel } from '../cost/prices.ts';
import { newJobId, runJob } from '../job/run.ts';
import { higgsfieldFromEnv } from '../images/higgsfield.ts';
import { PROVIDERS, providerOf } from '../model/provider.ts';
import { modelFor } from '../model/reach.ts';
import { readRequest } from '../request/read.ts';
import { SEARCHES_PER_JOB } from '../search/ledger.ts';
import { fileStore } from '../store/files.ts';
import { workspaceFor } from '../workspace/paths.ts';
import { readOptions } from './options.ts';
import { printReading, terminalRenderer } from './render.ts';
import { bold, dim, dollars, usd, yellow } from './style.ts';

/**
 * `npm run cubby -- run "<request>"`: a real run. It spends money, so it shows how the
 * request was read and what it could cost, and starts only after a person says yes.
 */
export async function runCommand(args: string[]): Promise<number> {
  const options = readOptions(args);
  const request = options.words.join(' ').trim();
  if (!request) throw new Error('Give the request in quotes: npm run cubby -- run "research looks into …, then design …"');

  const company = await loadCompany(options.company);
  const reading = readRequest(request, company);
  if (!reading.ok) throw new Error(reading.problem);

  if (fs.existsSync('.env')) process.loadEnvFile('.env');
  // The company's model says whose key the run needs.
  const provider = PROVIDERS[providerOf(company.model)];
  if (!process.env[provider.keyName]) {
    throw new Error(`A real run with ${company.model} needs an ${provider.name} API key. Copy .env.example to .env and put the key after ${provider.keyName}=. To try cubby without a key: npm run demo`);
  }

  const workspace = workspaceFor(company, 'real');
  const store = fileStore(workspace);
  const now = new Date();
  const id = newJobId(request, now);
  const monthSpent = new CostLog(store).spentInMonth(now);
  const { perJobUsd, perMonthUsd } = company.budget;

  printReading(company, request, reading.steps, process.stdout, reading.route);
  console.log();
  console.log(`  This job can spend up to ${bold(dollars(perJobUsd))}, the per-job cap, on ${company.model}.`);
  console.log(`  This month so far: ${usd(monthSpent)} of ${dollars(perMonthUsd)}.`);
  const searchers = company.teams.flatMap((team) => team.members.filter((member) => member.searchesWeb));
  if (searchers.length > 0) {
    console.log(`  ${dim(`Web search is on for ${searchers.map((m) => m.name).join(' and ')}: at most ${SEARCHES_PER_JOB} searches in the job, ${usd(SEARCH_USD)} each plus the reading, inside the same cap.`)}`);
  }
  const images = higgsfieldFromEnv();
  console.log(`  ${dim(images ? `Images are on: each costs about ${usd(images.usdEach)} and counts against the same cap.` : 'Images are off (no HF_CREDENTIALS), so image briefs stay as text.')}`);
  if (!isKnownModel(company.model)) {
    console.log(`  ${yellow(`No price is listed for ${company.model}, so it is costed as the most expensive model in src/cost/prices.ts.`)}`);
  }

  const gate = new ApprovalGate(store);
  const approval = gate.ask({ kind: 'run', job: id, what: request, usd: perJobUsd });

  if (options.yes) {
    gate.decide(approval.id, 'approved', 'command line (--yes)');
  } else if (process.stdin.isTTY) {
    const prompt = readline.createInterface({ input: process.stdin, output: process.stdout });
    const answer = await prompt.question('  Run it? [y/N] ');
    prompt.close();
    gate.decide(approval.id, /^y(es)?$/i.test(answer.trim()) ? 'approved' : 'rejected', 'command line');
  } else {
    // Nobody is at the keyboard to ask, and silence is not approval.
    gate.decide(approval.id, 'rejected', 'command line (nobody to ask)');
    throw new Error('Not started: there is nobody to ask for approval here. Add --yes to approve the spend up front.');
  }

  if (!gate.isApproved(approval.id)) {
    console.log('  Not started. Nothing was spent.\n');
    return 0;
  }

  const record = await runJob({
    company,
    request,
    steps: reading.steps,
    route: reading.route,
    model: modelFor(company.model),
    ...(images ? { images } : {}),
    store,
    id,
    runApproval: approval.id,
    onEvent: terminalRenderer(company, { workspace: workspace.root, showReading: false }),
  });
  console.log(`  ${dim('Files'.padEnd(10))}${workspace.root}`);
  console.log();
  return record.status === 'done' ? 0 : 1;
}
