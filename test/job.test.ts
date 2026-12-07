import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ApprovalGate } from '../src/approvals/gate.ts';
import type { Stamped } from '../src/events.ts';
import { NotApproved, runJob } from '../src/job/run.ts';
import type { ModelCall } from '../src/model/types.ts';
import { readRequest } from '../src/request/read.ts';
import { fakeModel, spoken, tempWorkspace, tinyCompany } from './helpers.ts';

const request = 'Research looks into kettles, then design makes a poster.';

function setup(options: { reply?: (call: ModelCall) => string | undefined; company?: ReturnType<typeof tinyCompany>; billing?: 'real' | 'simulated' } = {}) {
  const company = options.company ?? tinyCompany();
  const reading = readRequest(request, company);
  if (!reading.ok) throw new Error(reading.problem);
  const model = fakeModel(options.reply, options.billing ? { billing: options.billing } : {});
  const workspace = tempWorkspace(company, options.billing);
  const events: Stamped[] = [];
  const job = { company, request, steps: reading.steps, model, workspace, onEvent: (e: Stamped) => events.push(e) };
  return { company, model, workspace, events, job };
}

describe('hand-offs', () => {
  it("gives each team the previous team's finished work", async () => {
    const { job, model } = setup({
      reply: (call) => (call.who.team === 'research' && call.who.phase === 'draft' ? '# Kettle findings\n\nCopper boils fastest.' : undefined),
    });
    const record = await runJob(job);

    expect(record.status).toBe('done');
    expect(record.outcomes.map((o) => o.team)).toEqual(['research', 'design']);

    const designCalls = model.calls.filter((c) => c.who.team === 'design');
    expect(designCalls.length).toBeGreaterThan(0);
    for (const call of designCalls) {
      expect(call.prompt).toContain('Copper boils fastest.');
      expect(call.prompt).toContain('Handed to your team by Research');
    }
    // The first team has nothing handed to it.
    expect(model.calls[0]?.prompt).not.toContain('<handoff>');
  });

  it("hands on the revision, not the draft the checker sent back", async () => {
    const { job, model } = setup({
      reply: (call) => {
        if (call.who.team !== 'research') return undefined;
        if (call.who.phase === 'draft') return '# Findings\n\nFirst attempt.';
        if (call.who.phase === 'review') return 'VERDICT: revise\n1. Try again.';
        if (call.who.phase === 'revise') return '# Findings\n\nSecond attempt.';
        return undefined;
      },
    });
    await runJob(job);
    const firstDesignCall = model.calls.find((c) => c.who.team === 'design');
    expect(firstDesignCall?.prompt).toContain('Second attempt.');
    expect(firstDesignCall?.prompt).not.toContain('First attempt.');
  });

  it('saves each piece of work as a Markdown file and records the job', async () => {
    const { job, workspace } = setup();
    const record = await runJob(job);

    for (const outcome of record.outcomes) {
      const saved = fs.readFileSync(outcome.file, 'utf8');
      expect(saved).toContain(`team: ${outcome.team}`);
      expect(saved).toContain('status: done');
      expect(saved).toContain('demo: true');
    }
    const onDisk = JSON.parse(fs.readFileSync(path.join(workspace.jobs, `${record.id}.json`), 'utf8')) as { status: string };
    expect(onDisk.status).toBe('done');
  });

  it('writes every event to a file as it happens', async () => {
    const { job, workspace, events } = setup();
    const record = await runJob(job);
    const lines = fs.readFileSync(path.join(workspace.jobs, `${record.id}.events.jsonl`), 'utf8').trim().split('\n');
    expect(lines).toHaveLength(events.length);
    expect(events[0]?.type).toBe('job-started');
    expect(events.at(-1)).toMatchObject({ type: 'job-finished', status: 'done' });
    expect(events.filter((e) => e.type === 'handed-off')).toEqual([expect.objectContaining({ from: 'research', to: 'design' })]);
  });
});

describe('rule enforcement in a job', () => {
  const company = tinyCompany({ rules: [{ kind: 'banned-words', words: ['addictive'], why: 'We do not oversell.' }] });
  const stubborn = (call: ModelCall) =>
    call.who.team === 'research' && (call.who.phase === 'draft' || call.who.phase === 'revise') ? '# Kettles\n\nStill addictive.\n\n- [spend $5] A kettle' : undefined;

  it('blocks work that still breaks a rule, and does not run the next team', async () => {
    const { job, model, events } = setup({ company, reply: stubborn });
    const record = await runJob(job);

    expect(record.status).toBe('blocked');
    expect(record.reason).toContain('house rule');
    expect(record.outcomes).toHaveLength(1);
    expect(model.calls.some((c) => c.who.team === 'design')).toBe(false);
    expect(events.some((e) => e.type === 'handed-off')).toBe(false);
  });

  it('still saves the blocked work, marked as blocked, and asks for nothing on its behalf', async () => {
    const { job, workspace } = setup({ company, reply: stubborn });
    const record = await runJob(job);

    const outcome = record.outcomes[0];
    expect(outcome?.status).toBe('blocked');
    expect(fs.readFileSync(outcome?.file ?? '', 'utf8')).toContain('status: blocked');
    expect(new ApprovalGate(workspace.approvals).list()).toEqual([]);
  });
});

describe('approval gates in a job', () => {
  it('turns what a team asks for into pending approvals and carries nothing out', async () => {
    const { job, workspace, events } = setup({
      reply: (call) =>
        call.who.team === 'design' && call.who.phase === 'draft'
          ? '# Poster\n\nA poster.\n\n## Needs approval\n\n- [spend $40] Print fifty posters\n- [send] Email the poster to the mailing list'
          : undefined,
    });
    const record = await runJob(job);

    const approvals = new ApprovalGate(workspace.approvals).list();
    expect(approvals).toMatchObject([
      { id: 'A1', kind: 'spend', usd: 40, team: 'design', status: 'pending', what: 'Print fifty posters' },
      { id: 'A2', kind: 'send', team: 'design', status: 'pending', what: 'Email the poster to the mailing list' },
    ]);
    expect(record.outcomes[1]?.approvals).toEqual(['A1', 'A2']);
    expect(events.filter((e) => e.type === 'approval-asked')).toHaveLength(2);
  });

  it('refuses to start a job that spends real money without an approval', async () => {
    const { job, model, workspace } = setup({ billing: 'real' });
    await expect(runJob(job)).rejects.toBeInstanceOf(NotApproved);
    expect(model.calls).toHaveLength(0);
    expect(fs.existsSync(workspace.jobs)).toBe(false);
  });

  it('refuses a pending or rejected approval, and one given for a different job', async () => {
    const { job, model, workspace } = setup({ billing: 'real' });
    const gate = new ApprovalGate(workspace.approvals);

    const pending = gate.ask({ kind: 'run', job: 'job-1', what: request });
    await expect(runJob({ ...job, id: 'job-1', runApproval: pending.id })).rejects.toBeInstanceOf(NotApproved);

    gate.decide(pending.id, 'rejected', 'test');
    await expect(runJob({ ...job, id: 'job-1', runApproval: pending.id })).rejects.toBeInstanceOf(NotApproved);

    const other = gate.ask({ kind: 'run', job: 'job-2', what: request });
    gate.decide(other.id, 'approved', 'test');
    await expect(runJob({ ...job, id: 'job-1', runApproval: other.id })).rejects.toBeInstanceOf(NotApproved);

    const spend = gate.ask({ kind: 'spend', job: 'job-1', what: 'A kettle' });
    gate.decide(spend.id, 'approved', 'test');
    await expect(runJob({ ...job, id: 'job-1', runApproval: spend.id })).rejects.toBeInstanceOf(NotApproved);

    expect(model.calls).toHaveLength(0);
  });

  it('runs a real job once its own approval is given', async () => {
    const { job, model, workspace } = setup({ billing: 'real' });
    const gate = new ApprovalGate(workspace.approvals);
    const approval = gate.ask({ kind: 'run', job: 'job-1', what: request });
    gate.decide(approval.id, 'approved', 'test');

    const record = await runJob({ ...job, id: 'job-1', runApproval: approval.id });
    expect(record.status).toBe('done');
    expect(record.billing).toBe('real');
    expect(spoken(model).length).toBeGreaterThan(0);
    expect(fs.readFileSync(record.outcomes[0]?.file ?? '', 'utf8')).not.toContain('demo: true');
  });
});

describe('when something goes wrong', () => {
  it('records a failed job with the reason, and keeps the work finished before it', async () => {
    const { job } = setup({
      reply: (call) => {
        if (call.who.team === 'design' && call.who.phase === 'draft') throw new Error('The model is unavailable.');
        return undefined;
      },
    });
    const record = await runJob(job);
    expect(record.status).toBe('failed');
    expect(record.reason).toBe('The model is unavailable.');
    expect(record.outcomes.map((o) => o.team)).toEqual(['research']);
    expect(fs.existsSync(record.outcomes[0]?.file ?? '')).toBe(true);
  });
});
