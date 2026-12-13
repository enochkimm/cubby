import { describe, expect, it } from 'vitest';
import gameStudio from '../examples/game-studio/company.ts';
import { TYPICAL_SECONDS, estimateSeconds, teamSeconds } from '../src/cost/estimate.ts';
import { readFile } from 'node:fs/promises';
import { readRequest } from '../src/request/read.ts';
import type { Recording } from '../src/recording.ts';
import { applyEvent as reduce, initialState } from '../site/src/replay/state.ts';
import { timeOf } from '../site/src/replay/timing.ts';
import { listed } from '../src/record/listed.ts';
import { aboutMinutes, clock, minutesAndSeconds, shortAbout, shortTime } from '../src/words.ts';

describe('saying how long', () => {
  it('rounds a guess to minutes and no finer', () => {
    expect(aboutMinutes(20)).toBe('under a minute');
    expect(aboutMinutes(70)).toBe('about a minute');
    expect(aboutMinutes(400)).toBe('about 7 minutes');
  });

  it('gives a measured time in minutes and seconds', () => {
    expect(minutesAndSeconds(42)).toBe('42 seconds');
    expect(minutesAndSeconds(60)).toBe('1 minute');
    expect(minutesAndSeconds(61)).toBe('1 minute 1 second');
    expect(minutesAndSeconds(402.4)).toBe('6 minutes 42 seconds');
  });

  it('gives a measured time in few words for a tight space', () => {
    expect(shortTime(59)).toBe('59 sec');
    expect(shortTime(68)).toBe('1 min 8 sec');
    expect(shortTime(120)).toBe('2 min');
    expect(shortTime(0)).toBe('0 sec');
  });

  it('gives a rough time in few words for a list', () => {
    expect(shortAbout(20)).toBe('under 1 min');
    expect(shortAbout(68)).toBe('1 min');
    expect(shortAbout(404)).toBe('7 min');
  });

  it('writes a running clock', () => {
    expect(clock(7.9)).toBe('0:07');
    expect(clock(134)).toBe('2:14');
  });
});

describe('guessing how long a job takes', () => {
  const reading = readRequest('Plan the launch of a small puzzle game about sorting mail.', gameStudio);
  const steps = reading.ok ? reading.steps : [];

  it('counts a team that searches as the longer kind', () => {
    const one = (team: string) => estimateSeconds({ company: gameStudio, steps: [{ team, stage: 0, task: '' }] });
    expect(one('research')).toBe(TYPICAL_SECONDS.searchingTeam + TYPICAL_SECONDS.summary);
    expect(one('writing')).toBe(TYPICAL_SECONDS.team + TYPICAL_SECONDS.summary);
  });

  it('gives each team longer in a job that more teams share', () => {
    const writing = gameStudio.teams.find((team) => team.id === 'writing');
    expect(teamSeconds(writing, 6)).toBeGreaterThan(teamSeconds(writing, 2));
  });

  it('comes close to what six-team runs really took', () => {
    // Two recorded six-team runs took 400 and 408 seconds.
    const guess = estimateSeconds({ company: gameStudio, steps }, true);
    expect(guess).toBeGreaterThan(380);
    expect(guess).toBeLessThan(440);
  });

  it('adds time for pictures only when a team that makes them is on the job', () => {
    const base = (team: string, pictures: number) => estimateSeconds({ company: gameStudio, steps: [{ team, stage: 0, task: '' }], pictures });
    expect(base('design', 2) - base('design', 0)).toBe(2 * TYPICAL_SECONDS.picture);
    expect(base('writing', 2)).toBe(base('writing', 0));
  });
});

describe('the clock on a run being made', () => {
  const at = (seconds: number) => new Date(Date.UTC(2026, 0, 5, 12, 0, seconds)).toISOString();
  const now = (seconds: number) => Date.parse(at(seconds));
  const steps = [
    { team: 'research', stage: 0, task: '' },
    { team: 'writing', stage: 1, task: '' },
  ];
  // The second of two teams, which does not search.
  const second = TYPICAL_SECONDS.team + TYPICAL_SECONDS.perTeamOnJob;
  const started = reduce(initialState, { type: 'job-started', at: at(0), job: 'j', company: gameStudio.name, request: 'r', billing: 'simulated', steps });

  it('counts up from the first event and reckons every team still to come', () => {
    const time = timeOf(started, gameStudio, now(10));
    expect(time.elapsed).toBe(10);
    expect(time.left).toBe(TYPICAL_SECONDS.searchingTeam + second + TYPICAL_SECONDS.summary + TYPICAL_SECONDS.choosing);
  });

  it('takes off what the team at work has already spent, and never promises less than a few seconds', () => {
    const working = reduce(started, { type: 'step-started', at: at(10), step: 1, team: 'research', task: '', upNext: [] });
    const after = second + TYPICAL_SECONDS.summary + TYPICAL_SECONDS.choosing;
    expect(timeOf(working, gameStudio, now(40)).left).toBe(TYPICAL_SECONDS.searchingTeam - 30 + after);
    expect(timeOf(working, gameStudio, now(600)).left).toBe(5 + after);
  });

  it('stops at the job\'s last event and gives no time left', () => {
    const done = reduce(started, { type: 'job-finished', at: at(95), job: 'j', status: 'done', usd: 0 });
    expect(timeOf(done, gameStudio, now(5000))).toEqual({ elapsed: 95, left: null });
  });
});

describe('how long a recorded run took', () => {
  const read = async (name: string) => JSON.parse(await readFile(new URL(`../site/public/runs/game-studio--${name}.json`, import.meta.url), 'utf8')) as Recording;

  it('is listed for a real run, from the stamps on its job', async () => {
    const real = await read('mail-sorting-game');
    const seconds = listed(real).seconds ?? 0;
    expect(seconds).toBe(Math.round((Date.parse(real.job.finishedAt) - Date.parse(real.job.startedAt)) / 1000));
    expect(seconds).toBeGreaterThan(60);
  });

  it('is left off a scripted run, whose clock is made up', async () => {
    expect(listed(await read('demo')).seconds).toBeUndefined();
  });
});
