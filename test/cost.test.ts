import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { CostLog } from '../src/cost/log.ts';
import { BudgetStop, meter } from '../src/cost/meter.ts';
import { costUsd, isKnownModel, priceFor } from '../src/cost/prices.ts';
import { runJob } from '../src/job/run.ts';
import type { ModelCall } from '../src/model/types.ts';
import { readRequest } from '../src/request/read.ts';
import { fakeModel, tempWorkspace, tinyCompany } from './helpers.ts';

const MODEL = 'claude-sonnet-5-5'; // $2 in, $10 out per million tokens: easy arithmetic
const now = () => new Date('2026-03-15T12:00:00Z');

function call(maxOutputTokens: number): ModelCall {
  return { model: MODEL, system: 's', prompt: 'p', maxOutputTokens, who: { team: 'research', member: 'Ada', phase: 'draft' } };
}

function tempLog(): CostLog {
  return new CostLog(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cubby-cost-')), 'costs.jsonl'));
}

describe('prices', () => {
  it('prices a call from its input and output tokens', () => {
    expect(costUsd(MODEL, 1_000_000, 100_000)).toBeCloseTo(2 + 1);
  });

  it('uses the higher rate for a model that charges more for long prompts', () => {
    expect(priceFor('claude-haiku-5-5', 100_000).inputPerMTok).toBe(0.1);
    expect(priceFor('claude-haiku-5-5', 100_001).inputPerMTok).toBe(0.5);
  });

  it('prices a model it does not know as the most expensive one, never as free', () => {
    expect(isKnownModel('some-new-model')).toBe(false);
    expect(costUsd('some-new-model', 1_000_000, 0)).toBeGreaterThanOrEqual(costUsd('claude-opus-5-5', 1_000_000, 0));
  });
});

describe('cost caps', () => {
  // With 100 input tokens and these prices, a call allowed 100,000 output tokens could cost just over $1.
  const WORST_CASE_USD = costUsd(MODEL, 100, 100_000);

  it('makes a call that fits, and logs what it actually cost', async () => {
    const model = fakeModel(undefined, { outputTokens: 50 });
    const log = tempLog();
    const metered = meter({ model, budget: { perJobUsd: 2, perMonthUsd: 10 }, log, job: 'job-1', now });

    await metered(call(100_000));

    expect(model.calls).toHaveLength(1);
    expect(log.entries()).toMatchObject([{ job: 'job-1', team: 'research', member: 'Ada', phase: 'draft', inputTokens: 100, outputTokens: 50, billing: 'simulated' }]);
    expect(log.spentOnJob('job-1')).toBeCloseTo(costUsd(MODEL, 100, 50));
  });

  it('refuses a call whose worst case would pass the per-job cap, before making it', async () => {
    const model = fakeModel();
    const metered = meter({ model, budget: { perJobUsd: WORST_CASE_USD - 0.01, perMonthUsd: 10 }, log: tempLog(), job: 'job-1', now });

    await expect(metered(call(100_000))).rejects.toMatchObject({ name: 'BudgetStop', cap: 'job' });
    expect(model.calls).toHaveLength(0);
  });

  it('counts what the job has already spent', async () => {
    const model = fakeModel(undefined, { outputTokens: 60_000 }); // each call really costs about $0.60
    const metered = meter({ model, budget: { perJobUsd: 1.5, perMonthUsd: 10 }, log: tempLog(), job: 'job-1', now });

    await metered(call(100_000)); // $0 spent + $1.00 worst case fits under $1.50
    await expect(metered(call(100_000))).rejects.toBeInstanceOf(BudgetStop); // $0.60 spent + $1.00 does not
    expect(model.calls).toHaveLength(1);
  });

  it('refuses a call that would pass the monthly cap, counting other jobs this month', async () => {
    const log = tempLog();
    const earlier = { team: 'research', member: 'Ada', phase: 'draft' as const, model: MODEL, inputTokens: 0, outputTokens: 0, billing: 'real' as const };
    log.record({ ...earlier, at: '2026-03-02T09:00:00.000Z', job: 'older-job', usd: 4.5 });
    log.record({ ...earlier, at: '2026-02-27T09:00:00.000Z', job: 'last-month', usd: 100 });

    const model = fakeModel();
    const metered = meter({ model, budget: { perJobUsd: 2, perMonthUsd: 5 }, log, job: 'job-1', now });

    // February's $100 is not counted; March's $4.50 plus a possible $1 passes $5.
    await expect(metered(call(100_000))).rejects.toMatchObject({ cap: 'month' });
    expect(model.calls).toHaveLength(0);

    // A smaller call still fits under what is left of the month.
    await metered(call(1_000));
    expect(model.calls).toHaveLength(1);
  });
});

describe('a job that reaches its cap', () => {
  it('stops, says why, and keeps the work finished before the cap', async () => {
    // Priced so that the first team fits under the cap and the second does not.
    const company = tinyCompany({ model: MODEL, budget: { perJobUsd: 0.1, perMonthUsd: 5 } });
    const reading = readRequest('Research looks into kettles, then design makes a poster.', company);
    if (!reading.ok) throw new Error(reading.problem);
    const model = fakeModel(undefined, { inputTokens: 1_000, outputTokens: 1_500 });

    const record = await runJob({ company, request: 'r', steps: reading.steps, model, workspace: tempWorkspace(company) });

    expect(record.status).toBe('stopped');
    expect(record.reason).toContain('per-job cost cap of $0.10');
    expect(record.usd).toBeLessThanOrEqual(0.1);
    expect(record.outcomes.map((o) => o.team)).toEqual(['research']);
    expect(fs.existsSync(record.outcomes[0]?.file ?? '')).toBe(true);
  });
});
