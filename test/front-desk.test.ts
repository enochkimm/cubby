import { describe, expect, it } from 'vitest';
import { defineCompany } from '../src/company/define.ts';
import type { Stamped } from '../src/events.ts';
import { parseGrade } from '../src/job/coordinator.ts';
import { runJob } from '../src/job/run.ts';
import type { ModelCall } from '../src/model/types.ts';
import { readRequest } from '../src/request/read.ts';
import { memoryStore } from '../src/store/memory.ts';
import { SOURCES, desk, fakeModel, spoken, tinyCompany } from './helpers.ts';

const request = 'Research looks into kettles, then design makes a poster.';

async function run(reply?: (call: ModelCall) => string | undefined, text = request, company = tinyCompany({ teams: [desk, ...tinyCompany().teams] })) {
  const reading = readRequest(text, company);
  if (!reading.ok) throw new Error(reading.problem);
  const model = fakeModel(reply);
  const store = memoryStore();
  const events: Stamped[] = [];
  const record = await runJob({ company, request: text, steps: reading.steps, route: reading.route, model, store, onEvent: (e) => events.push(e) });
  return { record, model, store, events };
}

describe('the front desk', () => {
  it('grades each team after its checker and writes the summary last, and does none of the work', async () => {
    const { record, model } = await run();
    expect(spoken(model)).toEqual([
      'Ada:plan', 'Ben:part', 'Ada:draft', 'Cy:review', 'Gus:grade',
      'Dee:plan', 'Eli:part', 'Dee:draft', 'Fay:review', 'Gus:grade',
      'Gus:summary',
    ]);
    expect(record.outcomes.map((o) => o.team)).toEqual(['research', 'design']);
  });

  it('sends weak work back once with its fixes, and hands on the reworked version', async () => {
    const { model, events, record } = await run((call) => {
      if (call.who.phase === 'grade') return call.who.about === 'research' ? 'GRADE: redo\n1. Name the three kettles.' : 'GRADE: redo\n1. Still thin.';
      if (call.who.team === 'research' && call.who.phase === 'redo') return `# Kettles, named\n\nThe three kettles are named. ${SOURCES}`;
      return undefined;
    });

    const redo = model.calls.find((c) => c.who.team === 'research' && c.who.phase === 'redo');
    expect(redo?.prompt).toContain('1. Name the three kettles.');
    expect(model.calls.find((c) => c.who.team === 'design')?.prompt).toContain('The three kettles are named.');

    // Once per team, however the coordinator would grade the rework.
    expect(spoken(model).filter((s) => s === 'Gus:grade')).toHaveLength(2);
    expect(spoken(model).filter((s) => s.endsWith(':redo'))).toEqual(['Ada:redo', 'Dee:redo']);
    expect(events.filter((e) => e.type === 'graded').map((e) => [e.team, e.by, e.verdict])).toEqual([
      ['research', 'Gus', 'redo'],
      ['design', 'Gus', 'redo'],
    ]);
    expect(record.status).toBe('done');
  });

  it('checks reworked work against the house rules like any other', async () => {
    const { record, model } = await run((call) => {
      if (call.who.phase === 'grade') return 'GRADE: redo\n1. Cut the links.';
      if (call.who.team === 'research' && call.who.phase === 'redo') return '# Kettles\n\nNo links at all.';
      return undefined;
    });
    expect(record.status).toBe('blocked');
    expect(record.outcomes[0]?.violations.map((v) => v.rule)).toEqual(['required-sources']);
    expect(model.calls.some((c) => c.who.team === 'design')).toBe(false);
  });

  it('does not grade work that is already blocked by a house rule', async () => {
    const { model } = await run((call) => (call.who.team === 'research' && (call.who.phase === 'draft' || call.who.phase === 'revise') ? '# Kettles\n\nNo links.' : undefined));
    expect(spoken(model)).not.toContain('Gus:grade');
  });

  it('gives the grader the rubric and the summary writer what is waiting for approval', async () => {
    const { model } = await run((call) => (call.who.team === 'design' && call.who.phase === 'draft' ? '# Poster\n\nA poster.\n\n## Needs approval\n\n- [spend $40] Print fifty posters' : undefined));
    const grade = model.calls.find((c) => c.who.phase === 'grade');
    for (const question of ['answer', 'specific', 'sourced', 'house rules']) expect(grade?.prompt).toContain(question);
    expect(model.calls.at(-1)?.prompt).toContain('Print fifty posters');
  });

  it('saves the summary under the front desk and records it on the job', async () => {
    const { record, store, events } = await run();
    expect(record.summary?.title).toBe('Summary by Gus');
    expect(store.work.get(record.summary?.file ?? '')).toContain('team: front-desk');
    expect(events.filter((e) => e.type === 'work-saved').map((e) => [e.step, e.team])).toEqual([[1, 'research'], [2, 'design'], [0, 'front-desk']]);
  });

  it('reports who routed the request, and which way', async () => {
    const named = await run();
    expect(named.events.find((e) => e.type === 'routed')).toMatchObject({ by: 'Gus', route: 'named' });
    const byDefault = await run(undefined, 'Is a kettle shop worth opening?');
    expect(byDefault.events.find((e) => e.type === 'routed')).toMatchObject({ by: 'Gus', route: 'default' });
  });

  it('still writes a summary when the job is blocked, and leaves the job blocked', async () => {
    const { record, model } = await run((call) => (call.who.team === 'research' && (call.who.phase === 'draft' || call.who.phase === 'revise') ? '# Kettles\n\nNo links.' : undefined));
    expect(record.status).toBe('blocked');
    expect(record.summary).toBeDefined();
    expect(model.calls.at(-1)?.prompt).toContain('blocked');
  });

  it('tells the front desk which teams the request left out, and nothing of the kind when every team was used', async () => {
    const some = await run(undefined, 'Design makes a poster about kettles.');
    expect(some.record.outcomes.map((o) => o.team)).toEqual(['design']);
    expect(some.model.calls.at(-1)?.prompt).toContain('Research did not work on it.');
    expect(some.model.calls.at(-1)?.prompt).toContain('which teams were not needed');

    const all = await run();
    expect(all.model.calls.at(-1)?.prompt).not.toContain('did not work on it');
  });

  it('tells the front desk which rule the blocked work broke, without handing on the work', async () => {
    const { model } = await run((call) => (call.who.team === 'research' && (call.who.phase === 'draft' || call.who.phase === 'revise') ? '# Kettles\n\nNo links, and a secret aside.' : undefined));
    const summary = model.calls.at(-1)?.prompt ?? '';
    expect(summary).toContain('It still broke this house rule after revision');
    expect(summary).toMatch(/source/iu);
    expect(summary).not.toContain('a secret aside');
  });

  it('runs without a front desk: nobody grades and there is no summary', async () => {
    const { record, model, events } = await run(undefined, request, tinyCompany());
    expect(spoken(model).some((s) => s.startsWith('Gus'))).toBe(false);
    expect(record.summary).toBeUndefined();
    expect(events.find((e) => e.type === 'routed')).toEqual(expect.not.objectContaining({ by: expect.anything() }));
  });
});

describe('reading a grade', () => {
  it('reads pass or redo from the first line and keeps the notes', () => {
    expect(parseGrade('GRADE: pass')).toEqual({ verdict: 'pass', notes: '' });
    expect(parseGrade('**Grade:** redo\n1. Add prices.')).toEqual({ verdict: 'redo', notes: '1. Add prices.' });
  });

  it('treats a reply with no grade as a redo, so unclear grading never waves work through', () => {
    expect(parseGrade('Looks fine.')).toEqual({ verdict: 'redo', notes: 'Looks fine.' });
  });
});

describe('the default route', () => {
  const company = defineCompany({ name: 'Standard Co', about: 'Uses the standard teams.' });
  const text = 'Is a kettle shop worth opening?';
  const reply = (call: ModelCall) => {
    const { team, phase } = call.who;
    if (phase === 'plan') return 'Kofi: dig\nAnouk: count\nIto: sketch\nPetra: build\nYuki: schedule';
    if (phase === 'draft') return `# ${team} work\n\nThe ${team} result. Call: go. Status: not run. ${SOURCES}`;
    return undefined;
  };

  it('runs every working team in order, with Design, Writing and Development sharing a stage', async () => {
    const { record, events } = await run(reply, text, company);
    expect(record.outcomes.map((o) => o.team)).toEqual(['research', 'strategy', 'design', 'writing', 'development', 'operations']);
    expect(events.filter((e) => e.type === 'step-started').map((e) => [e.team, e.upNext])).toEqual([
      ['research', []],
      ['strategy', []],
      ['design', ['writing', 'development']],
      ['writing', ['development']],
      ['development', []],
      ['operations', []],
    ]);
  });

  it('starts both teams of a shared stage from the same hand-off, and hands both results on together', async () => {
    const { model, events } = await run(reply, text, company);
    const first = (team: string) => model.calls.find((c) => c.who.team === team)?.prompt ?? '';

    expect(first('design')).toContain('The strategy result.');
    expect(first('writing')).toContain('The strategy result.');
    expect(first('writing')).not.toContain('The design result.');
    expect(first('operations')).toContain('The design result.');
    expect(first('operations')).toContain('The writing result.');
    expect(first('operations')).toContain('The development result.');
    expect(first('development')).toContain('The strategy result.');
    expect(first('development')).not.toContain('The design result.');
    expect(first('operations')).not.toContain('The strategy result.');

    expect(events.filter((e) => e.type === 'handed-off').map((e) => `${e.from}>${e.to}`)).toEqual([
      'research>strategy',
      'strategy>design',
      'strategy>writing',
      'strategy>development',
      'design>operations',
      'writing>operations',
      'development>operations',
    ]);
    expect(events.filter((e) => e.type === 'handed-off').every((e) => e.by === 'Noor')).toBe(true);
  });

  it('holds Strategy to ending with a call, in code', async () => {
    const { record } = await run((call) => (call.who.team === 'strategy' && (call.who.phase === 'draft' || call.who.phase === 'revise') ? '# Plan\n\nWe could do several things.' : reply(call)), text, company);
    expect(record.status).toBe('blocked');
    expect(record.outcomes.at(-1)).toMatchObject({ team: 'strategy', violations: [expect.objectContaining({ rule: 'required-phrase' })] });
  });
});
