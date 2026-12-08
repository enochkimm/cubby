import { describe, expect, it } from 'vitest';
import company from '../examples/game-studio/company.ts';
import { request, script } from '../examples/game-studio/demo.ts';
import { flowOf, nowLine, roomToWatch, teamSteps } from '../site/src/replay/narrate.ts';
import { applyEvent, initialState } from '../site/src/replay/state.ts';
import type { OfficeState } from '../site/src/replay/state.ts';
import type { Stamped } from '../src/events.ts';
import { runJob } from '../src/job/run.ts';
import { scriptedModel } from '../src/model/scripted.ts';
import { readRequest } from '../src/request/read.ts';
import { memoryStore } from '../src/store/memory.ts';
import { tinyCompany } from './helpers.ts';

/** The demo run as a list of states, one after each event, with the event that led to it. */
async function story(): Promise<{ event: Stamped; state: OfficeState }[]> {
  const reading = readRequest(request, company);
  if (!reading.ok) throw new Error(reading.problem);
  const events: Stamped[] = [];
  await runJob({ company, request, steps: reading.steps, route: reading.route, model: scriptedModel(script), store: memoryStore(), onEvent: (e) => events.push(e) });
  let state = initialState;
  return events.map((event) => ({ event, state: (state = applyEvent(state, event)) }));
}

const team = (id: string) => {
  const found = company.teams.find((t) => t.id === id);
  if (!found) throw new Error(`no team ${id}`);
  return found;
};

describe('telling a run as it happens', () => {
  it('always has something to say while a run is going, and never says it is done before it is', async () => {
    for (const { state } of await story()) {
      const line = nowLine(state, company);
      expect(line).not.toBe('');
      if (state.status === 'running') expect(line).not.toMatch(/^The job|^Stopped|^Blocked/);
    }
  });

  it('says who is doing what, in plain words', async () => {
    const said = new Set((await story()).map(({ state }) => nowLine(state, company)));
    for (const line of [
      'Noor is reading the request.',
      'Mara is splitting up the work.',
      'Kofi is doing their part.',
      'Mara is writing it up.',
      'Quill is checking the draft.',
      'Mara is fixing what the check found.',
      'Noor is grading the work from Player Research.',
      'Noor is carrying the work from Player Research to Strategy.',
      'Noor is carrying the work from Strategy to Design, Writing and Development.',
      'Soren is checking the draft.',
      'Pell is reworking it after the grade.',
      'Noor is writing the summary for you.',
      'The job is done.',
    ]) {
      expect(said).toContain(line);
    }
  });

  it('lists the run from the request to the summary, and moves each team from later to now to done', async () => {
    const states = await story();
    const at = (when: (entry: { event: Stamped; state: OfficeState }) => boolean) => {
      const entry = states.find(when);
      if (!entry) throw new Error('that moment is not in the run');
      return flowOf(entry.state, company).map((step) => `${step.id}:${step.progress}`);
    };

    expect(at(({ event }) => event.type === 'routed')).toEqual(['route:now', 'research:later', 'strategy:later', 'design:later', 'writing:later', 'development:later', 'operations:later', 'summary:later']);
    expect(at(({ event }) => event.type === 'step-started' && event.team === 'design')).toEqual([
      'route:done', 'research:done', 'strategy:done', 'design:now', 'writing:next', 'development:next', 'operations:later', 'summary:later',
    ]);
    expect(at(({ event }) => event.type === 'speaking' && event.phase === 'summary')).toEqual([
      'route:done', 'research:done', 'strategy:done', 'design:done', 'writing:done', 'development:done', 'operations:done', 'summary:now',
    ]);
    expect(flowOf(states.at(-1)?.state ?? initialState, company).every((step) => step.progress === 'done')).toBe(true);
  });

  it('uses the names a company gives its teams, and lists only the teams on this run', async () => {
    const flow = flowOf((await story()).at(-1)?.state ?? initialState, company);
    expect(flow.map((step) => step.label)).toEqual(['Noor reads the request', 'Player Research', 'Strategy', 'Design', 'Writing', 'Development', 'Operations', 'Noor writes the summary']);

    const named = applyEvent(initialState, { type: 'job-started', at: '', job: 'j', company: 'c', request: 'r', billing: 'simulated', steps: [{ team: 'writing', task: 't', stage: 0 }] });
    expect(flowOf(named, company).map((step) => step.id)).toEqual(['route', 'writing', 'summary']);
  });

  it('marks a team whose work was blocked, and has no coordinator steps for a company without one', () => {
    const bare = tinyCompany();
    let state = applyEvent(initialState, { type: 'job-started', at: '', job: 'j', company: 'c', request: 'r', billing: 'simulated', steps: [{ team: 'research', task: 't', stage: 0 }] });
    state = applyEvent(state, { type: 'step-started', at: '', step: 1, team: 'research', task: 't', upNext: [] });
    state = applyEvent(state, { type: 'work-saved', at: '', step: 1, team: 'research', title: 'T', file: 'f', status: 'blocked' });
    expect(flowOf(state, bare)).toEqual([{ id: 'research', label: 'Research', progress: 'blocked', team: 'research' }]);
    expect(nowLine(applyEvent(initialState, { type: 'job-started', at: '', job: 'j', company: 'c', request: 'r', billing: 'simulated', steps: [] }), bare)).toBe('The request has arrived.');
  });

  it('names the steps inside a team by its size, and which one it is on', async () => {
    const states = await story();
    const during = (teamId: string, phase: string) => states.find(({ event }) => event.type === 'speaking' && event.team === teamId && event.phase === phase)?.state ?? initialState;

    expect(teamSteps(during('research', 'part'), team('research'), true)).toEqual({ steps: ['Split', 'Parts', 'Write up', 'Check', 'Grade'], current: 'Parts' });
    expect(teamSteps(during('writing', 'revise'), team('writing'), true)).toEqual({ steps: ['Write up', 'Check', 'Grade'], current: 'Check' });
    expect(teamSteps(initialState, team('front-desk'), false)).toEqual({ steps: ['Write up'], current: null });
    const grading = states.find(({ event }) => event.type === 'speaking' && event.phase === 'grade')?.state ?? initialState;
    expect(teamSteps(grading, team('research'), true).current).toBe('Grade');
  });

  it('says which room to watch: the team at work, and the whole office for a hand-off or the summary', async () => {
    const states = await story();
    const watch = (when: (event: Stamped) => boolean) => roomToWatch(states.find(({ event }) => when(event))?.state ?? initialState);

    expect(roomToWatch(initialState)).toBeNull();
    expect(watch((e) => e.type === 'speaking' && e.team === 'strategy')).toBe('strategy');
    expect(watch((e) => e.type === 'speaking' && e.phase === 'grade')).toBe('research');
    expect(watch((e) => e.type === 'handed-off')).toBeNull();
    expect(watch((e) => e.type === 'speaking' && e.phase === 'summary')).toBeNull();
    expect(roomToWatch(states.at(-1)?.state ?? initialState)).toBeNull();
  });
});
