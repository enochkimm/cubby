import { describe, expect, it } from 'vitest';
import { MAX_STEPS, readRequest } from '../src/request/read.ts';
import type { Step } from '../src/request/read.ts';
import { defineCompany } from '../src/company/define.ts';
import { desk, tinyCompany } from './helpers.ts';

const company = tinyCompany();

function steps(text: string, from = company): Step[] {
  const reading = readRequest(text, from);
  if (!reading.ok) throw new Error(reading.problem);
  return reading.steps;
}

describe('reading a request', () => {
  it('reads teams in the order they are named, each with its own part', () => {
    expect(steps('Research looks into tea kettles, then design makes a concept.')).toEqual([
      { team: 'research', task: 'looks into tea kettles', stage: 0 },
      { team: 'design', task: 'makes a concept', stage: 1 },
    ]);
  });

  it('follows the order written, not the order teams are defined in', () => {
    expect(steps('Design sketches a logo. Then research checks whether it is already taken.').map((s) => s.team)).toEqual(['design', 'research']);
  });

  it('does not treat an everyday use of a team name as naming the team', () => {
    expect(steps('Research looks into level design and art and design trends, then design makes a concept.')).toEqual([
      { team: 'research', task: 'looks into level design and art and design trends', stage: 0 },
      { team: 'design', task: 'makes a concept', stage: 1 },
    ]);
  });

  it('accepts "the … team" anywhere in a sentence', () => {
    expect(steps('We need a name. I want the research team to find five options and the design team to pick one.')).toEqual([
      { team: 'research', task: 'find five options', stage: 0 },
      { team: 'design', task: 'pick one', stage: 1 },
    ]);
  });

  it('understands hand-off phrases', () => {
    expect(steps('Research compares three kettles and hands it to design to draw the best one.')).toEqual([
      { team: 'research', task: 'compares three kettles', stage: 0 },
      { team: 'design', task: 'draw the best one', stage: 1 },
    ]);
    expect(steps('Research compares kettles. Send that over to design for a poster.').map((s) => s.team)).toEqual(['research', 'design']);
  });

  it('accepts aliases, any capitalisation, and list items', () => {
    expect(steps('1. RESEARCHERS: find sources\n2. Design: lay them out')).toEqual([
      { team: 'research', task: 'find sources', stage: 0 },
      { team: 'design', task: 'lay them out', stage: 1 },
    ]);
  });

  it('treats a team named twice in a row as one step', () => {
    expect(steps('Research finds sources. Research also ranks them. Then design lays them out.').map((s) => s.team)).toEqual(['research', 'design']);
  });

  it('lets the same team come back later in the chain', () => {
    expect(steps('Research finds sources, then design lays them out, then research checks the layout.').map((s) => s.team)).toEqual([
      'research',
      'design',
      'research',
    ]);
  });

  it('finds the task when it comes before the team name', () => {
    expect(steps('Find three sources on kettles, research team.')).toEqual([{ team: 'research', task: 'Find three sources on kettles', stage: 0 }]);
  });

  it('follows the company\'s default route when no team is named, and gives every team the whole request', () => {
    const reading = readRequest('Please write something nice about kettles.', company);
    expect(reading).toEqual({
      ok: true,
      route: 'default',
      steps: [
        { team: 'research', task: 'Please write something nice about kettles.', stage: 0 },
        { team: 'design', task: 'Please write something nice about kettles.', stage: 1 },
      ],
    });
  });

  it('takes "every team" as the person naming them all, so no coordinator narrows it', () => {
    const routed = company;
    for (const text of ['Is a kettle game worth making? I want every team to weigh in.', 'All six teams should look at this kettle idea.', 'Put the whole office on the kettle idea.', 'Ask all of the teams about kettles.']) {
      const reading = readRequest(text, routed);
      expect(reading.ok && reading.route, text).toBe('named');
      expect(reading.ok && reading.steps.map((step) => step.team), text).toEqual(['research', 'design']);
    }
    // Words that only sound like it leave the choice open.
    for (const text of ['Make something every player will like.', 'Which team should take the kettle idea?']) {
      const reading = readRequest(text, routed);
      expect(reading.ok && reading.route, text).toBe('default');
    }
  });

  it('puts teams that share a stop on the default route in the same stage', () => {
    const reading = readRequest('Is a kettle shop worth opening?', defineCompany({ name: 'Standard Co', about: 'Uses the standard teams.' }));
    if (!reading.ok) throw new Error(reading.problem);
    expect(reading.steps.map((s) => `${s.stage}:${s.team}`)).toEqual(['0:research', '1:strategy', '2:design', '2:writing', '2:development', '3:operations']);
  });

  it('marks a request that names teams as following the order it names', () => {
    const reading = readRequest('Design sketches a kettle, then research checks it.', company);
    expect(reading).toMatchObject({ ok: true, route: 'named' });
  });

  it('never makes the front desk a step, even when the request names it', () => {
    const withDesk = tinyCompany({ teams: [desk, ...company.teams] });
    expect(steps('Front desk, please ask research to compare kettles.', withDesk).map((s) => s.team)).toEqual(['research']);
  });

  it('explains what to do when no team is named and the company has no default route', () => {
    const reading = readRequest('Please write something nice about kettles.', tinyCompany({ route: [] }));
    expect(reading.ok).toBe(false);
    if (!reading.ok) {
      expect(reading.problem).toContain('No team is named');
      expect(reading.problem).toContain('Research, Design');
    }
  });

  it('refuses an empty request', () => {
    expect(readRequest('  \n', company)).toEqual({ ok: false, problem: 'The request is empty.' });
  });

  it('refuses a chain longer than the limit', () => {
    const chain = Array.from({ length: MAX_STEPS + 1 }, (_, i) => `then ${i % 2 === 0 ? 'research' : 'design'} does part ${i}`).join(', ');
    const reading = readRequest(chain, company);
    expect(reading.ok).toBe(false);
    if (!reading.ok) expect(reading.problem).toContain(`${MAX_STEPS}`);
  });
});
