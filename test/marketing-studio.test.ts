import { describe, expect, it } from 'vitest';
import company from '../examples/marketing-studio/company.ts';
import { request, script } from '../examples/marketing-studio/demo.ts';
import { requests as presets } from '../examples/marketing-studio/requests.ts';
import { ApprovalGate } from '../src/approvals/gate.ts';
import { rolesOf } from '../src/company/roles.ts';
import { standardTeams } from '../src/company/template.ts';
import type { Stamped } from '../src/events.ts';
import { runJob } from '../src/job/run.ts';
import { scriptKey, scriptedModel } from '../src/model/scripted.ts';
import { readRequest } from '../src/request/read.ts';
import { memoryStore } from '../src/store/memory.ts';

/**
 * The second example company, run through the real engine. It exists to show that a company
 * file can restaff and rename every standard team, so these tests check that the changes
 * took and that the engine still treats each team as the kind it is.
 */
describe('the marketing studio example', () => {
  it('renames and restaffs the standard teams, and keeps their ids and kinds', () => {
    expect(company.teams.map((t) => [t.id, t.name])).toEqual([
      ['front-desk', 'Front Desk'],
      ['research', 'Insight'],
      ['strategy', 'Strategy'],
      ['design', 'Creative'],
      ['writing', 'Copy'],
      ['development', 'Digital'],
      ['operations', 'Production'],
    ]);
    expect(company.teams.every((t) => t.kind === t.id)).toBe(true);

    const own = company.teams.flatMap((t) => t.members.map((m) => m.name));
    const standard = standardTeams().flatMap((t) => t.members.map((m) => m.name));
    expect(own.filter((name) => standard.includes(name))).toEqual([]);
    expect(new Set(own).size).toBe(own.length);
  });

  it('has a Copy team of three, where the standard Writing team has two', () => {
    const copy = company.teams.find((t) => t.id === 'writing');
    if (!copy) throw new Error('unreachable');
    expect(rolesOf(copy)).toMatchObject({ lead: { name: 'Imani' }, teammates: [{ name: 'Rafa' }], checker: { name: 'Colette' } });
  });

  it('still holds its renamed teams to the standard rules, and keeps the default route', () => {
    expect(company.rules).toContainEqual(expect.objectContaining({ kind: 'required-sources', teams: ['research'] }));
    expect(company.rules).toContainEqual(expect.objectContaining({ kind: 'required-phrase', teams: ['strategy'] }));
    expect(company.rules).toContainEqual(expect.objectContaining({ kind: 'required-phrase', teams: ['development'] }));
    expect(company.route).toEqual(['research', 'strategy', ['design', 'writing', 'development'], 'operations']);
  });

  it('reads its teams by their new names', () => {
    const reading = readRequest(request, company);
    expect(reading).toMatchObject({ ok: true, route: 'named' });
    if (reading.ok) expect(reading.steps.map((s) => s.team)).toEqual(['research', 'writing']);
  });

  it('runs its demo from request to saved work, using every line of its script', async () => {
    const reading = readRequest(request, company);
    if (!reading.ok) throw new Error(reading.problem);
    const store = memoryStore();
    const events: Stamped[] = [];
    const used = new Set<string>();
    const scripted = scriptedModel(script);
    const model: typeof scripted = { ...scripted, complete: (call) => (used.add(scriptKey(call.who)), scripted.complete(call)) };
    const record = await runJob({ company, request, steps: reading.steps, route: reading.route, model, store, onEvent: (e) => events.push(e) });

    expect(record.status).toBe('done');
    expect(record.outcomes.map((o) => o.team)).toEqual(['research', 'writing']);
    expect([...used].sort()).toEqual(Object.keys(script).sort());

    // The one banned word is caught by code, and the saved work no longer has it.
    expect(events.filter((e) => e.type === 'rule-broken').map((e) => [e.team, e.violations[0]?.rule])).toEqual([['writing', 'banned-words']]);
    expect(store.work.get(record.outcomes[1]?.file ?? '')).not.toMatch(/guaranteed/i);

    expect(new ApprovalGate(store).list()).toMatchObject([{ kind: 'send', team: 'writing', status: 'pending' }]);
    expect(store.work.get(record.summary?.file ?? '')).toContain('team: front-desk');
  });

  it('offers preset requests this company can read, one of which asks for every team', () => {
    const readings = presets.map((preset) => readRequest(preset.request, company));
    expect(readings.every((r) => r.ok)).toBe(true);
    expect(readings.map((r) => (r.ok ? r.route : ''))).toEqual(['named', 'named', 'named', 'named']);
    const teams = (id: string) => {
      const reading = readings[presets.findIndex((preset) => preset.id === id)];
      return reading?.ok ? reading.steps.map((s) => s.team) : [];
    };
    expect(teams('cafe-review')).toEqual(['strategy', 'writing']);
    expect(teams('florist-window')).toEqual(['design', 'operations']);
    // This one names no team and asks for all of them, so it takes the whole route.
    expect(teams('bookshop-afternoons')).toEqual(['research', 'strategy', 'design', 'writing', 'development', 'operations']);
    expect(teams('bakery-newsletter')).toEqual(['research', 'writing']);
  });
});
