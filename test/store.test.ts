import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ApprovalGate } from '../src/approvals/gate.ts';
import { runJob } from '../src/job/run.ts';
import { readRequest } from '../src/request/read.ts';
import { fileStore } from '../src/store/files.ts';
import { memoryStore } from '../src/store/memory.ts';
import { workspaceFor } from '../src/workspace/paths.ts';
import { fakeModel, tinyCompany } from './helpers.ts';

const company = tinyCompany();
const request = 'Research looks into kettles, then design makes a poster.';

async function runWith<S extends ReturnType<typeof memoryStore> | ReturnType<typeof fileStore>>(store: S) {
  const reading = readRequest(request, company);
  if (!reading.ok) throw new Error(reading.problem);
  return runJob({ company, request, steps: reading.steps, model: fakeModel(), store, id: 'job-1', now: () => new Date('2026-03-15T12:00:00Z') });
}

describe('keeping output as files', () => {
  it('writes the work, the job record, the events, the costs and the approvals as plain files', async () => {
    const workspace = workspaceFor(company, 'simulated', fs.mkdtempSync(path.join(os.tmpdir(), 'cubby-store-')));
    const store = fileStore(workspace);
    const record = await runWith(store);
    new ApprovalGate(store).ask({ kind: 'send', job: 'job-1', what: 'Email the list' });

    for (const outcome of record.outcomes) {
      expect(outcome.file.startsWith(path.join(workspace.work, outcome.team))).toBe(true);
      expect(fs.readFileSync(outcome.file, 'utf8')).toContain(`team: ${outcome.team}`);
    }
    expect((JSON.parse(fs.readFileSync(path.join(workspace.jobs, 'job-1.json'), 'utf8')) as { status: string }).status).toBe('done');
    expect(fs.readFileSync(path.join(workspace.jobs, 'job-1.events.jsonl'), 'utf8').trim().split('\n').length).toBeGreaterThan(10);
    expect(fs.readFileSync(workspace.costs, 'utf8').trim().split('\n')).toHaveLength(8);
    // A second store on the same folder sees what the first one wrote.
    expect(fileStore(workspace).loadApprovals()).toMatchObject([{ id: 'A1', status: 'pending' }]);
    expect(fileStore(workspace).costs()).toHaveLength(8);
  });

  it('gives a second piece of work with the same title its own file', async () => {
    const workspace = workspaceFor(company, 'simulated', fs.mkdtempSync(path.join(os.tmpdir(), 'cubby-store-')));
    const store = fileStore(workspace);
    const first = await runWith(store);
    const second = await runWith(store);
    expect(second.outcomes[0]?.file).not.toBe(first.outcomes[0]?.file);
    expect(second.outcomes[0]?.file).toMatch(/-2\.md$/);
  });
});

describe('keeping output in memory', () => {
  it('produces the same job as the file store, and touches no files', async () => {
    const before = fs.existsSync('workspace') ? fs.readdirSync('workspace').length : 0;
    const store = memoryStore();
    const record = await runWith(store);

    expect(record.status).toBe('done');
    expect([...store.work.keys()]).toEqual(record.outcomes.map((o) => o.file));
    expect(store.costs()).toHaveLength(8);
    expect(fs.existsSync('workspace') ? fs.readdirSync('workspace').length : 0).toBe(before);
  });

  it('does not let a caller change stored approvals by holding on to the list', () => {
    const store = memoryStore();
    new ApprovalGate(store).ask({ kind: 'send', job: 'job-1', what: 'Email the list' });
    const held = store.loadApprovals();
    if (held[0]) held[0].status = 'approved';
    expect(new ApprovalGate(store).isApproved('A1')).toBe(false);
  });
});
