import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ApprovalGate } from '../approvals/gate.ts';
import { loadCompany } from '../company/load.ts';
import { runJob } from '../job/run.ts';
import { scriptedModel } from '../model/scripted.ts';
import type { Script } from '../model/scripted.ts';
import { readRequest } from '../request/read.ts';
import { fileStore } from '../store/files.ts';
import { workspaceFor } from '../workspace/paths.ts';
import { readOptions } from './options.ts';
import { terminalRenderer } from './render.ts';
import { bold, dim } from './style.ts';

/** What an example's demo.ts exports. */
interface DemoFile {
  request: string;
  script: Script;
}

const EXAMPLES = 'examples';

/**
 * `npm run demo [example]`: runs an example company on a request with scripted replies.
 * No key, no network, nothing spent. Everything except the words is the real engine.
 */
export async function demoCommand(args: string[]): Promise<number> {
  const options = readOptions(args);
  const name = options.words[0] ?? 'game-studio';
  const dir = path.join(EXAMPLES, name);
  if (!fs.existsSync(path.join(dir, 'demo.ts'))) {
    const available = fs.readdirSync(EXAMPLES).filter((d) => fs.existsSync(path.join(EXAMPLES, d, 'demo.ts')));
    throw new Error(`There is no demo called "${name}". Available: ${available.join(', ')}.`);
  }

  const company = await loadCompany(path.join(dir, 'company.ts'));
  const demo = (await import(pathToFileURL(path.resolve(dir, 'demo.ts')).href)) as DemoFile;

  const reading = readRequest(demo.request, company);
  if (!reading.ok) throw new Error(reading.problem);

  // Each demo starts from an empty folder, so every run produces the same files and totals.
  const workspace = workspaceFor(company, 'simulated');
  fs.rmSync(workspace.root, { recursive: true, force: true });
  const store = fileStore(workspace);

  console.log();
  console.log(`  ${bold('cubby')}  demo run`);
  console.log(`  ${dim('The replies are scripted. No API calls are made and nothing is spent.')}`);

  const record = await runJob({
    company,
    request: demo.request,
    steps: reading.steps,
    route: reading.route,
    model: scriptedModel(demo.script, { delayMs: options.fast ? 0 : 450 }),
    store,
    onEvent: terminalRenderer(company, { workspace: workspace.root, route: reading.route }),
  });

  const waiting = new ApprovalGate(store).list().filter((a) => a.status === 'pending').length;
  const label = (text: string) => dim(text.padEnd(10));
  console.log(`  ${label('')}${dim('Simulated: what this run would cost at list price.')}`);
  console.log(`  ${label('Files')}${workspace.root}`);
  if (waiting > 0) console.log(`  ${label('Waiting')}${waiting} ${waiting === 1 ? 'approval' : 'approvals'}: npm run cubby -- approvals --demo`);
  console.log(`  ${label('For real')}put a key in .env, then: npm run cubby -- run "<your request>"`);
  console.log();

  return record.status === 'done' ? 0 : 1;
}
