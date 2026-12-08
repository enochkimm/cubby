import { describe, expect, it } from 'vitest';
import company from '../examples/game-studio/company.ts';
import studio from '../examples/marketing-studio/company.ts';
import { request, script } from '../examples/game-studio/demo.ts';
import { captionFor } from '../site/src/office/caption.ts';
import { faceOf, lookFor, teamLooks } from '../site/src/office/character.ts';
import { lengthOf, tripTo } from '../site/src/office/paths.ts';
import { FIGURE_RADIUS, clearance, huddleSpots, layoutOffice, strollArea, visitSpot, wayToSeat } from '../site/src/office/layout.ts';
import type { Point, Room } from '../site/src/office/layout.ts';
import { applyEvent, initialState, memberKey } from '../site/src/replay/state.ts';
import type { OfficeState } from '../site/src/replay/state.ts';
import type { Stamped } from '../src/events.ts';
import { runJob } from '../src/job/run.ts';
import { scriptedModel } from '../src/model/scripted.ts';
import { readRequest } from '../src/request/read.ts';
import { memoryStore } from '../src/store/memory.ts';
import { workingTeams } from '../src/company/roles.ts';
import { standardTeams } from '../src/company/template.ts';
import { teamColour } from '../site/src/theme.ts';
import { tinyCompany } from './helpers.ts';

describe('the office floor plan', () => {
  it('gives every working team a room and every member a desk', () => {
    const floor = layoutOffice(company);
    expect(floor.rooms.map((r) => r.team.id)).toEqual(workingTeams(company).map((t) => t.id));
    for (const room of floor.rooms) {
      expect(room.desks.map((d) => d.member).sort()).toEqual(room.team.members.map((m) => m.name).sort());
    }
  });

  it('puts six teams in two rows of three', () => {
    for (const example of [company, studio]) {
      const { rooms } = layoutOffice(example);
      expect(rooms.map((r) => r.row)).toEqual([0, 0, 0, 1, 1, 1]);
    }
  });

  it('lays the rooms out in the order work reaches them on the default route', () => {
    const order = company.route.flatMap((stop) => (typeof stop === 'string' ? [stop] : stop));
    expect(layoutOffice(company).rooms.map((r) => r.team.id)).toEqual(order);
  });

  it('gives the front desk a counter in a lobby beside the rooms, facing them, not a room', () => {
    const floor = layoutOffice(company);
    const { reception, lobby } = floor;
    const seat = reception?.desks[0];
    if (!reception || !lobby || !seat) throw new Error('no reception');
    expect(reception.team.kind).toBe('front-desk');
    expect(seat.member).toBe('Noor');
    expect(floor.rooms).not.toContain(reception);

    // The lobby runs the depth of the office, outside the left-hand rooms.
    expect(lobby.x1).toBeLessThan(-floor.width / 2);
    expect([lobby.z0, lobby.z1]).toEqual([-floor.depth / 2, floor.depth / 2]);
    // The seat is in it, at the mouth of the corridor, and looks down the corridor at the rooms.
    expect(seat.x).toBeGreaterThan(lobby.x0);
    expect(seat.x).toBeLessThan(lobby.x1);
    expect(Math.abs(seat.z - (floor.lanes[0] ?? NaN))).toBeLessThan(1.15);
    expect(seat.facing).toBeCloseTo(Math.PI / 2);
    expect(reception.stops).toHaveLength(1);
    expect(reception.stops[0]?.outside.z).toBe(floor.lanes[0]);
  });

  it('builds no lobby for a company with no front desk', () => {
    const teams = workingTeams(company);
    const floor = layoutOffice({ ...company, teams });
    expect(floor.reception).toBeUndefined();
    expect(floor.lobby).toBeUndefined();
    expect(floor.rooms).toHaveLength(teams.length);
  });

  it('keeps a team the colour of its place in the company, wherever its room is', () => {
    const floor = layoutOffice(company);
    for (const room of [...floor.rooms, ...(floor.reception ? [floor.reception] : [])]) expect(room.colour).toBe(company.teams.indexOf(room.team));
    const colours = floor.rooms.map((r) => teamColour(r.colour, r.team.kind));
    expect(new Set(colours).size).toBe(colours.length);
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

  it('wraps a larger company into rows of four', () => {
    const [team] = workingTeams(company);
    if (!team) throw new Error('unreachable');
    const many = (count: number) => ({ ...company, teams: Array.from({ length: count }, (_, i) => ({ ...team, id: `team-${i}`, name: `Team ${i}` })) });
    expect(new Set(layoutOffice(many(7)).rooms.map((r) => r.z)).size).toBe(2);
    expect(new Set(layoutOffice(many(9)).rooms.map((r) => r.z)).size).toBe(3);
  });
});

describe('where people stand', () => {
  // Both examples, and a company with a team of every size from one to five.
  const [first] = workingTeams(company);
  if (!first) throw new Error('unreachable');
  const sized = [1, 2, 4, 5].map((size) => ({ ...first, id: `team-${size}`, name: `Team ${size}`, members: Array.from({ length: size }, (_, i) => ({ name: `Member ${size}.${i}`, title: 'Member', personality: 'Plain.' })) }));
  const offices = [company, studio, { ...company, teams: [...company.teams.filter((t) => t.kind === 'front-desk'), ...sized] }].map(layoutOffice);
  const everywhere = offices.flatMap((floor) => [...floor.rooms, ...(floor.reception ? [floor.reception] : [])]);
  const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
  const clearOf = (room: Room, point: Point) => Math.min(...room.obstacles.map((rect) => clearance(point, rect)));
  /** The least distance between a straight walk from a to b and any furniture in the room. */
  const walkClearOf = (room: Room, a: Point, b: Point) => {
    let least = Infinity;
    for (let step = 0; step <= 40; step++) least = Math.min(least, clearOf(room, { x: a.x + ((b.x - a.x) * step) / 40, z: a.z + ((b.z - a.z) * step) / 40 }));
    return least;
  };
  // A hair under a figure's radius, since several of these are set to exactly that.
  const room = FIGURE_RADIUS - 0.01;

  it('never puts anyone on a piece of furniture', () => {
    for (const r of everywhere) {
      // The reception has a seat and a way in. Only a team's room has a rug to gather on.
      const gathering = r.slots ? [...huddleSpots(r), ...(visitSpot(r) ? [visitSpot(r) as Point] : [])] : [];
      for (const spot of [...r.desks, ...r.stops.map((s) => s.inside), ...gathering]) expect(clearOf(r, spot)).toBeGreaterThanOrEqual(room);
      const stroll = strollArea(r);
      if (r.slots) for (const corner of [{ x: stroll.x0, z: stroll.z0 }, { x: stroll.x1, z: stroll.z0 }, { x: stroll.x0, z: stroll.z1 }, { x: stroll.x1, z: stroll.z1 }]) expect(clearOf(r, corner)).toBeGreaterThanOrEqual(room);
    }
  });

  it('never walks anyone through a piece of furniture on the way to or from their seat', () => {
    for (const r of offices.flatMap((floor) => floor.rooms)) {
      for (const seat of r.desks.filter((d) => d.seated)) {
        const [aisle, beside] = wayToSeat(seat);
        if (!aisle || !beside) throw new Error('unreachable');
        expect(walkClearOf(r, aisle, beside)).toBeGreaterThanOrEqual(room);
        expect(walkClearOf(r, beside, seat)).toBeGreaterThanOrEqual(room);
      }
    }
    for (const floor of offices) {
      const way = floor.reception?.stops[0];
      const seat = floor.reception?.desks[0];
      if (!floor.reception || !way || !seat) throw new Error('no reception');
      expect(walkClearOf(floor.reception, seat, way.inside)).toBeGreaterThanOrEqual(room);
      expect(walkClearOf(floor.reception, way.inside, way.outside)).toBeGreaterThanOrEqual(room);
    }
  });

  it('keeps people who can be standing at the same time from overlapping', () => {
    for (const r of offices.flatMap((floor) => floor.rooms)) {
      const together: Point[][] = [r.desks, huddleSpots(r), [...r.desks.filter((d) => d.role !== 'checker'), ...(visitSpot(r) ? [visitSpot(r) as Point] : [])]];
      expect(r.desks.filter((d) => d.seated).map((d) => d.role)).toEqual(['lead']);
      // The coordinator can be just inside any way in while the team is at its desks or on the rug.
      for (const stop of r.stops) together.push([stop.inside, ...r.desks], [stop.inside, ...huddleSpots(r)]);
      for (const group of together) {
        for (const a of group) for (const b of group) if (a !== b) expect(apart(a, b), `${r.team.id}: ${JSON.stringify(a)} and ${JSON.stringify(b)}`).toBeGreaterThanOrEqual(FIGURE_RADIUS * 2 - 0.001);
      }
      const stroll = strollArea(r);
      const nearest = (p: Point) => ({ x: Math.min(Math.max(p.x, stroll.x0), stroll.x1), z: Math.min(Math.max(p.z, stroll.z0), stroll.z1) });
      for (const fixed of [...r.stops.map((s) => s.inside), ...r.desks.filter((d) => !d.seated)]) expect(apart(fixed, nearest(fixed))).toBeGreaterThanOrEqual(FIGURE_RADIUS * 2 - 0.001);
    }
  });

  it('keeps every piece of furniture inside its own room', () => {
    for (const r of offices.flatMap((floor) => floor.rooms)) {
      for (const rect of r.obstacles) {
        expect(rect.x0).toBeGreaterThanOrEqual(r.x - r.width / 2);
        expect(rect.x1).toBeLessThanOrEqual(r.x + r.width / 2);
        expect(rect.z0).toBeGreaterThanOrEqual(r.z - r.depth / 2);
        expect(rect.z1).toBeLessThanOrEqual(r.z + r.depth / 2);
      }
    }
  });
});

describe('ways into a room', () => {
  const floor = layoutOffice(company);
  const room = (id: string) => {
    const found = floor.rooms.find((r) => r.team.id === id);
    if (!found) throw new Error(`no room for ${id}`);
    return found;
  };

  it('gives every room a way in from the front, and rooms behind a corridor a doorway onto it', () => {
    for (const r of floor.rooms) {
      expect(r.stops.length).toBe(r.row === 0 ? 1 : 2);
      expect(r.backDoor === undefined).toBe(r.row === 0);
      for (const stop of r.stops) {
        expect(Math.abs(stop.inside.x - r.x)).toBeLessThan(r.width / 2);
        expect(Math.abs(stop.inside.z - r.z)).toBeLessThan(r.depth / 2);
        expect(stop.outside.z).toBe(floor.lanes[stop.lane]);
      }
    }
  });

  it('keeps the doorway clear of everyone in the room', () => {
    for (const r of floor.rooms) {
      const door = r.stops.find((stop) => stop.inside.x === r.backDoor?.x);
      if (!r.backDoor || !door) continue;
      for (const desk of r.desks) expect(Math.hypot(desk.x - door.inside.x, desk.z - door.inside.z)).toBeGreaterThan(FIGURE_RADIUS * 2);
    }
  });

  it('walks between rooms on opposite sides of the corridor along the corridor', () => {
    const from = room('strategy').stops[0];
    if (!from) throw new Error('unreachable');
    const trip = tripTo(floor, from, room('development'));
    const corridor = floor.lanes[0];
    // Out to the corridor, along it, and in through the doorway at the back.
    expect(trip.points.map((p) => p.z).slice(0, -1)).toEqual([corridor, corridor]);
    expect(trip.stop).toBe(room('development').stops[0]);
    expect(trip.points.at(-1)).toEqual(room('development').stops[0]?.inside);
  });

  it('reaches every room from the reception along the one corridor, and gets back', () => {
    const reception = floor.reception;
    const way = reception?.stops[0];
    if (!reception || !way) throw new Error('no reception');
    const corridor = floor.lanes[0];
    for (const r of floor.rooms) {
      const out = tripTo(floor, way, r);
      expect(out.points.slice(0, -1).every((p) => p.z === corridor)).toBe(true);
      const home = tripTo(floor, out.stop, reception);
      expect(home.points.slice(0, -1).every((p) => p.z === corridor)).toBe(true);
      expect(home.points.at(-1)).toEqual(way.inside);
    }
  });

  it('takes the shorter way when a room has two ways in', () => {
    const fromBehind = room('research').stops[0];
    const fromFront = room('operations').stops[1];
    if (!fromBehind || !fromFront) throw new Error('unreachable');
    expect(tripTo(floor, fromBehind, room('writing')).stop.lane).toBe(0);
    expect(tripTo(floor, fromFront, room('writing')).stop.lane).toBe(1);
  });

  it('goes round the end of the office when two rooms share no walkway', () => {
    const [team] = workingTeams(company);
    if (!team) throw new Error('unreachable');
    const nine = layoutOffice({ ...company, teams: Array.from({ length: 9 }, (_, i) => ({ ...team, id: `team-${i}`, name: `Team ${i}` })) });
    const from = nine.rooms[0]?.stops[0];
    const to = nine.rooms[8];
    if (!from || !to) throw new Error('unreachable');
    const trip = tripTo(nine, from, to);
    expect(Math.max(...trip.points.map((p) => Math.abs(p.x)))).toBeGreaterThan(nine.width / 2);
    expect(lengthOf(trip.points)).toBeGreaterThan(nine.depth / 2);
  });
});

describe('the line under a room\'s name', () => {
  it('says so when the team has saved nothing', () => {
    expect(captionFor([])).toBe('No work yet');
  });

  it('shows the latest title, and counts the earlier ones', () => {
    expect(captionFor(['Launch plan'])).toBe('“Launch plan”');
    expect(captionFor(['First draft', 'Launch plan', 'Budget'])).toBe('“Budget”  +2');
  });

  it('shortens a title that would not fit', () => {
    const caption = captionFor(['What players want from a short cosy puzzle game about sorting mail']);
    expect(caption.length).toBeLessThanOrEqual(42);
    expect(caption).toMatch(/^“What players want from a short cosy.*…”$/);
  });
});

describe('team colours', () => {
  it('gives the front desk a colour no other team has, wherever it comes in the company', () => {
    const others = Array.from({ length: 12 }, (_, index) => teamColour(index));
    for (const index of [0, 3, 7]) expect(others).not.toContain(teamColour(index, 'front-desk'));
    expect(teamColour(2, 'research')).toBe(teamColour(2));
  });
});

describe('a member\'s look', () => {
  it('is the same every time for the same name', () => {
    expect(lookFor('Mara')).toEqual(lookFor('Mara'));
    expect(teamLooks(['Mara', 'Kofi', 'Quill'])).toEqual(teamLooks(['Mara', 'Kofi', 'Quill']));
  });

  it('gives everyone in the standard company a different face', () => {
    const faces = standardTeams().flatMap((team) => teamLooks(team.members.map((m) => m.name)).map(faceOf));
    expect(new Set(faces).size).toBe(faces.length);
  });

  it('never gives two teammates the same hair style or the same thing to wear', () => {
    const names = ['Ann', 'Anne', 'Anna', 'Hannah', 'Nan'];
    const looks = teamLooks(names);
    expect(new Set(looks.map((l) => l.hairStyle)).size).toBe(names.length);
    expect(new Set(looks.map((l) => l.extra)).size).toBe(names.length);
  });
});

describe('the office state during a job', () => {
  async function demoEvents(): Promise<Stamped[]> {
    const reading = readRequest(request, company);
    if (!reading.ok) throw new Error(reading.problem);
    const events: Stamped[] = [];
    await runJob({ company, request, steps: reading.steps, route: reading.route, model: scriptedModel(script), store: memoryStore(), onEvent: (e) => events.push(e) });
    return events;
  }

  it('shows who is working while they work, and nobody once they have spoken', async () => {
    const events = await demoEvents();
    let state: OfficeState = initialState;
    for (const event of events) {
      state = applyEvent(state, event);
      if (event.type === 'speaking') {
        expect(state.activity[memberKey(event.team, event.member)]).toEqual({ kind: 'working', phase: event.phase });
        // The coordinator speaks from the front desk about whichever team is busy.
        if (event.team !== 'front-desk') expect(state.busyTeam).toBe(event.team);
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
    expect(state.upNext).toEqual([]);
    expect(state.work.map((w) => w.team)).toEqual(['research', 'strategy', 'design', 'writing', 'development', 'operations', 'front-desk']);
    expect(state.approvals.map((a) => a.kind)).toEqual(['send', 'spend', 'send']);
    expect(state.costUsd).toBeGreaterThan(0);
    // Two broken house rules, and one image brief left as text.
    expect(state.feed.filter((line) => line.tone === 'rule')).toHaveLength(3);
  });

  it('shows the second team of a shared stage as up next while the first works', async () => {
    const events = await demoEvents();
    let state: OfficeState = initialState;
    const seen: [string | null, string[]][] = [];
    for (const event of events) {
      state = applyEvent(state, event);
      if (event.type === 'step-started') seen.push([state.busyTeam, state.upNext]);
    }
    expect(seen).toEqual([
      ['research', []],
      ['strategy', []],
      ['design', ['writing', 'development']],
      ['writing', ['development']],
      ['development', []],
      ['operations', []],
    ]);
  });

  it('keeps every hand-off in order, with who carries it', async () => {
    const state = (await demoEvents()).reduce(applyEvent, initialState);
    expect(state.handoffs.map((h) => `${h.from}>${h.to}`)).toEqual(['research>strategy', 'strategy>design', 'strategy>writing', 'strategy>development', 'design>operations', 'writing>operations', 'development>operations']);
    expect(state.handoffs.every((h) => h.by === 'Noor')).toBe(true);
  });

  it('says in the feed who routed the request and how each piece was graded', async () => {
    const state = (await demoEvents()).reduce(applyEvent, initialState);
    expect(state.feed[0]).toMatchObject({ who: 'Noor', text: expect.stringContaining('every team') });
    expect(state.feed.filter((line) => line.text.startsWith('graded the work')).map((line) => line.text)).toEqual([
      'graded the work: pass',
      'graded the work: pass',
      'graded the work: pass',
      'graded the work and sent it back once',
      'graded the work: pass',
      'graded the work: pass',
    ]);
  });

  it('adds up what each team has spent, to the same total as the job', async () => {
    const state = (await demoEvents()).reduce(applyEvent, initialState);
    expect(Object.keys(state.spending).sort()).toEqual(['design', 'development', 'front-desk', 'operations', 'research', 'strategy', 'writing']);
    const calls = Object.values(state.spending).reduce((sum, team) => sum + team.calls, 0);
    const usd = Object.values(state.spending).reduce((sum, team) => sum + team.usd, 0);
    expect(calls).toBe(34);
    expect(usd).toBeCloseTo(state.costUsd);
  });

  it('keeps how the job ended, and why when it did not end well', () => {
    const finished = applyEvent(initialState, { type: 'job-finished', job: 'j', status: 'stopped', reason: 'Stopped at the per-job cost cap.', usd: 0.1, at: '' });
    expect(finished.result).toEqual({ status: 'stopped', reason: 'Stopped at the per-job cost cap.' });
    expect(applyEvent(initialState, { type: 'job-finished', job: 'j', status: 'done', usd: 0.1, at: '' }).result).toEqual({ status: 'done' });
  });
});
