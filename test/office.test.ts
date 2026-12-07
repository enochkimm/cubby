import { describe, expect, it } from 'vitest';
import company from '../examples/game-studio/company.ts';
import { request, script } from '../examples/game-studio/demo.ts';
import { lookFor } from '../site/src/office/character.ts';
import { layoutOffice } from '../site/src/office/layout.ts';
import { applyEvent, initialState, memberKey } from '../site/src/replay/state.ts';
import type { OfficeState } from '../site/src/replay/state.ts';
import type { Stamped } from '../src/events.ts';
import { runJob } from '../src/job/run.ts';
import { scriptedModel } from '../src/model/scripted.ts';
import { readRequest } from '../src/request/read.ts';
import { memoryStore } from '../src/store/memory.ts';
import { tinyCompany } from './helpers.ts';

describe('the office floor plan', () => {
  it('gives every team a room and every member a desk', () => {
    const floor = layoutOffice(company);
    expect(floor.rooms.map((r) => r.team.id)).toEqual(company.teams.map((t) => t.id));
    for (const room of floor.rooms) {
      expect(room.desks.map((d) => d.member).sort()).toEqual(room.team.members.map((m) => m.name).sort());
    }
  });

  it('keeps every desk inside its own room, and rooms apart from each other', () => {
    const { rooms } = layoutOffice(company);
    for (const room of rooms) {
      for (const desk of room.desks) {
        expect(Math.abs(desk.x - room.x)).toBeLessThan(room.width / 2);
        expect(Math.abs(desk.z - room.z)).toBeLessThan(room.depth / 2);
      }
    }
    for (const a of rooms) {
      for (const b of rooms) {
        if (a === b) continue;
        const apartInX = Math.abs(a.x - b.x) >= (a.width + b.width) / 2;
        const apartInZ = Math.abs(a.z - b.z) >= (a.depth + b.depth) / 2;
        expect(apartInX || apartInZ).toBe(true);
      }
    }
  });

  it('builds a different office for a different company', () => {
    expect(layoutOffice(tinyCompany()).rooms).toHaveLength(2);
    expect(layoutOffice(tinyCompany()).width).toBeLessThan(layoutOffice(company).width);
  });

  it('wraps a larger company into rows', () => {
    const [team] = company.teams;
    if (!team) throw new Error('unreachable');
    const seven = { ...company, teams: Array.from({ length: 7 }, (_, i) => ({ ...team, id: `team-${i}`, name: `Team ${i}` })) };
    const rows = new Set(layoutOffice(seven).rooms.map((r) => r.z));
    expect(rows.size).toBe(3);
  });
});

describe('a member\'s look', () => {
  it('is the same every time for the same name', () => {
    expect(lookFor('Mara')).toEqual(lookFor('Mara'));
  });

  it('differs across a team often enough to tell people apart', () => {
    const looks = company.teams.flatMap((t) => t.members).map((m) => JSON.stringify(lookFor(m.name)));
    expect(new Set(looks).size).toBe(looks.length);
  });
});

describe('the office state during a job', () => {
  async function demoEvents(): Promise<Stamped[]> {
    const reading = readRequest(request, company);
    if (!reading.ok) throw new Error(reading.problem);
    const events: Stamped[] = [];
    await runJob({ company, request, steps: reading.steps, model: scriptedModel(script), store: memoryStore(), onEvent: (e) => events.push(e) });
    return events;
  }

  it('shows who is working while they work, and nobody once they have spoken', async () => {
    const events = await demoEvents();
    let state: OfficeState = initialState;
    for (const event of events) {
      state = applyEvent(state, event);
      if (event.type === 'speaking') {
        expect(state.activity[memberKey(event.team, event.member)]).toEqual({ kind: 'working', phase: event.phase });
        expect(state.busyTeam).toBe(event.team);
      }
      if (event.type === 'spoke') {
        expect(state.activity[memberKey(event.team, event.member)]).toEqual({ kind: 'idle' });
      }
    }
  });

  it('ends with the work, the approvals and the cost, and an empty office', async () => {
    const state = (await demoEvents()).reduce(applyEvent, initialState);
    expect(state.status).toBe('finished');
    expect(state.busyTeam).toBeNull();
    expect(state.activity).toEqual({});
    expect(state.work.map((w) => w.team)).toEqual(['research', 'design', 'community']);
    expect(state.approvals.map((a) => a.kind)).toEqual(['spend', 'send']);
    expect(state.costUsd).toBeGreaterThan(0);
    expect(state.feed.filter((line) => line.tone === 'rule')).toHaveLength(2);
  });

  it('adds up what each team has spent, to the same total as the job', async () => {
    const state = (await demoEvents()).reduce(applyEvent, initialState);
    expect(Object.keys(state.spending).sort()).toEqual(['community', 'design', 'research']);
    const calls = Object.values(state.spending).reduce((sum, team) => sum + team.calls, 0);
    const usd = Object.values(state.spending).reduce((sum, team) => sum + team.usd, 0);
    expect(calls).toBe(17);
    expect(usd).toBeCloseTo(state.costUsd);
  });

  it('keeps how the job ended, and why when it did not end well', () => {
    const finished = applyEvent(initialState, { type: 'job-finished', job: 'j', status: 'stopped', reason: 'Stopped at the per-job cost cap.', usd: 0.1, at: '' });
    expect(finished.result).toEqual({ status: 'stopped', reason: 'Stopped at the per-job cost cap.' });
    expect(applyEvent(initialState, { type: 'job-finished', job: 'j', status: 'done', usd: 0.1, at: '' }).result).toEqual({ status: 'done' });
  });
});
