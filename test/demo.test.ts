import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import company from '../examples/game-studio/company.ts';
import { request, script } from '../examples/game-studio/demo.ts';
import { ApprovalGate } from '../src/approvals/gate.ts';
import type { Stamped } from '../src/events.ts';
import { runJob } from '../src/job/run.ts';
import { scriptedModel } from '../src/model/scripted.ts';
import { readRequest } from '../src/request/read.ts';
import { tempWorkspace } from './helpers.ts';

/**
 * The shipped demo, run through the real engine. If a change to the engine or to the example
 * would break `npm run demo`, or stop it showing a feature it is meant to show, this fails.
 */
describe('the game studio demo', () => {
  it('runs from request to saved work and shows each feature once', async () => {
    const reading = readRequest(request, company);
    if (!reading.ok) throw new Error(reading.problem);
    expect(reading.steps.map((s) => s.team)).toEqual(['research', 'design', 'community']);

    const workspace = tempWorkspace(company);
    const events: Stamped[] = [];
    const record = await runJob({ company, request, steps: reading.steps, model: scriptedModel(script), workspace, onEvent: (e) => events.push(e) });

    expect(record.status).toBe('done');
    expect(record.billing).toBe('simulated');
    expect(record.usd).toBeGreaterThan(0);
    expect(record.usd).toBeLessThan(company.budget.perJobUsd);

    // Two drafts are sent back by a house rule; both pass after revision.
    const broken = events.filter((e) => e.type === 'rule-broken');
    expect(broken.map((e) => [e.team, e.stage, e.violations[0]?.rule])).toEqual([
      ['research', 'draft', 'required-sources'],
      ['community', 'draft', 'banned-words'],
    ]);

    // One checker approves outright; the other two ask for changes.
    expect(events.filter((e) => e.type === 'reviewed').map((e) => e.verdict)).toEqual(['revise', 'approve', 'revise']);

    // One request to spend and one to send, both left for a person.
    expect(new ApprovalGate(workspace.approvals).list()).toMatchObject([
      { kind: 'spend', usd: 40, team: 'design', status: 'pending' },
      { kind: 'send', team: 'community', status: 'pending' },
    ]);

    // The saved work says it came from a demo.
    for (const outcome of record.outcomes) {
      expect(fs.readFileSync(outcome.file, 'utf8')).toContain('Demo run.');
    }
  });

  it('uses every line of its script', async () => {
    const reading = readRequest(request, company);
    if (!reading.ok) throw new Error(reading.problem);
    const used = new Set<string>();
    const record = await runJob({
      company,
      request,
      steps: reading.steps,
      model: scriptedModel(script),
      workspace: tempWorkspace(company),
      onEvent: (e) => {
        if (e.type === 'spoke') used.add(`${e.team}/${e.member}/${e.phase}`);
      },
    });
    expect(record.status).toBe('done');
    expect([...used].sort()).toEqual(Object.keys(script).sort());
  });
});
