import { describe, expect, it } from 'vitest';
import company from '../examples/game-studio/company.ts';
import { request, script } from '../examples/game-studio/demo.ts';
import { requests as presets } from '../examples/game-studio/requests.ts';
import { ApprovalGate } from '../src/approvals/gate.ts';
import type { Stamped } from '../src/events.ts';
import { runJob } from '../src/job/run.ts';
import { scriptKey, scriptedModel } from '../src/model/scripted.ts';
import { readRequest } from '../src/request/read.ts';
import { memoryStore } from '../src/store/memory.ts';

async function runDemo() {
  const reading = readRequest(request, company);
  if (!reading.ok) throw new Error(reading.problem);
  const store = memoryStore();
  const events: Stamped[] = [];
  const used = new Set<string>();
  const scripted = scriptedModel(script);
  const model: typeof scripted = { ...scripted, complete: (call) => (used.add(scriptKey(call.who)), scripted.complete(call)) };
  const record = await runJob({ company, request, steps: reading.steps, route: reading.route, model, store, onEvent: (e) => events.push(e) });
  return { reading, record, store, events, used };
}

/**
 * The shipped demo, run through the real engine. If a change to the engine or to the example
 * would break `npm run demo`, or stop it showing a feature it is meant to show, this fails.
 */
describe('the game studio demo', () => {
  it('follows the default route, because its request names no team', async () => {
    const { reading } = await runDemo();
    expect(reading.route).toBe('default');
    expect(reading.steps.map((s) => `${s.stage}:${s.team}`)).toEqual(['0:research', '1:strategy', '2:design', '2:writing', '2:development', '3:operations']);
  });

  it('runs from request to saved work and shows each feature once', async () => {
    const { record, store, events } = await runDemo();

    expect(record.status).toBe('done');
    expect(record.billing).toBe('simulated');
    expect(record.usd).toBeGreaterThan(0);
    expect(record.usd).toBeLessThan(company.budget.perJobUsd);

    // Two drafts are sent back by a house rule; both pass after revision.
    const broken = events.filter((e) => e.type === 'rule-broken');
    expect(broken.map((e) => [e.team, e.stage, e.violations[0]?.rule])).toEqual([
      ['research', 'draft', 'required-sources'],
      ['writing', 'draft', 'banned-words'],
    ]);

    // Checkers approve two pieces outright and ask for changes to four.
    expect(events.filter((e) => e.type === 'reviewed').map((e) => [e.team, e.verdict])).toEqual([
      ['research', 'revise'],
      ['strategy', 'approve'],
      ['design', 'approve'],
      ['writing', 'revise'],
      ['development', 'revise'],
      ['operations', 'revise'],
    ]);

    // The front desk grades all six and sends one back.
    expect(events.filter((e) => e.type === 'graded').map((e) => e.verdict)).toEqual(['pass', 'pass', 'pass', 'redo', 'pass', 'pass']);

    // Development's work says that none of it has been run, which a house rule requires.
    const built = record.outcomes.find((o) => o.team === 'development');
    expect(store.work.get(built?.file ?? '')).toContain('Status: not run');

    // Design writes an image brief; with the add-on off, it stays a brief.
    expect(events.filter((e) => e.type === 'image-skipped').map((e) => e.team)).toEqual(['design']);
    expect(events.some((e) => e.type === 'image-made')).toBe(false);

    // Operations asks to spend and to send; all of it is left for a person, and Writing sends nothing.
    expect(new ApprovalGate(store).list()).toMatchObject([
      { kind: 'send', team: 'operations', status: 'pending' },
      { kind: 'spend', usd: 40, team: 'operations', status: 'pending' },
      { kind: 'send', team: 'operations', status: 'pending' },
    ]);

    // The saved work says it came from a demo, and the summary is saved with it.
    for (const outcome of record.outcomes) expect(store.work.get(outcome.file)).toContain('Demo run.');
    expect(store.work.get(record.summary?.file ?? '')).toContain('team: front-desk');
  });

  it('uses every line of its script', async () => {
    const { used } = await runDemo();
    expect([...used].sort()).toEqual(Object.keys(script).sort());
  });

  it('offers preset requests this company can read', () => {
    expect(presets.length).toBeGreaterThanOrEqual(3);
    for (const preset of presets) expect(readRequest(preset.request, company)).toMatchObject({ ok: true });
  });
});
