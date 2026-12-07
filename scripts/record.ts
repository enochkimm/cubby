import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ApprovalGate } from '../src/approvals/gate.ts';
import { loadCompany } from '../src/company/load.ts';
import { CostLog } from '../src/cost/log.ts';
import type { Stamped } from '../src/events.ts';
import { runJob } from '../src/job/run.ts';
import { scriptedModel } from '../src/model/scripted.ts';
import type { Script } from '../src/model/scripted.ts';
import type { Recording } from '../src/recording.ts';
import { readRequest } from '../src/request/read.ts';
import { workspaceFor } from '../src/workspace/paths.ts';

/**
 * Runs each example's demo through the engine and saves the result as one JSON file per
 * company in site/public/demo/. The website replays these files.
 *
 * The recordings are committed, so they must come out the same on every machine: the clock
 * is fixed and steps forward two seconds each time it is read, the job id is fixed, and file
 * paths are stored relative to the workspace.
 *
 *   npm run record
 */

const EXAMPLES = 'examples';
const OUT = 'site/public/demo';

function fixedClock(): () => Date {
  // Midday UTC falls on the same calendar day in almost every time zone.
  let time = Date.parse('2026-01-05T12:00:00Z');
  return () => new Date((time += 2000));
}

async function record(name: string): Promise<Recording> {
  const dir = path.join(EXAMPLES, name);
  const company = await loadCompany(path.join(dir, 'company.ts'));
  const demo = (await import(pathToFileURL(path.resolve(dir, 'demo.ts')).href)) as { request: string; script: Script };

  const reading = readRequest(demo.request, company);
  if (!reading.ok) throw new Error(`${name}: ${reading.problem}`);

  const workspace = workspaceFor(company, 'simulated', fs.mkdtempSync(path.join(os.tmpdir(), 'cubby-record-')));
  const inWorkspace = (file: string) => path.relative(workspace.root, file).split(path.sep).join('/');

  const events: Stamped[] = [];
  const job = await runJob({
    company,
    request: demo.request,
    steps: reading.steps,
    model: scriptedModel(demo.script),
    workspace,
    id: `demo-${name}`,
    now: fixedClock(),
    onEvent: (event) => events.push(event.type === 'work-saved' ? { ...event, file: inWorkspace(event.file) } : event),
  });
  if (job.status !== 'done') throw new Error(`${name}: the demo ended as "${job.status}". ${job.reason ?? ''}`);

  return {
    company,
    job: { ...job, outcomes: job.outcomes.map((o) => ({ ...o, file: inWorkspace(o.file) })) },
    events,
    work: job.outcomes.map((o) => ({
      file: inWorkspace(o.file),
      team: o.team,
      title: o.title,
      status: o.status,
      markdown: fs.readFileSync(o.file, 'utf8'),
    })),
    costs: new CostLog(workspace.costs).entries(),
    approvals: new ApprovalGate(workspace.approvals).list(),
  };
}

const names = fs.readdirSync(EXAMPLES).filter((d) => fs.existsSync(path.join(EXAMPLES, d, 'demo.ts')));
fs.mkdirSync(OUT, { recursive: true });
for (const name of names) {
  const recording = await record(name);
  fs.writeFileSync(path.join(OUT, `${name}.json`), `${JSON.stringify(recording, null, 1)}\n`);
  console.log(`  recorded ${name}: ${recording.events.length} events, ${recording.work.length} pieces of work`);
}
fs.writeFileSync(path.join(OUT, 'index.json'), `${JSON.stringify(names)}\n`);
