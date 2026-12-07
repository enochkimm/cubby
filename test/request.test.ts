import { describe, expect, it } from 'vitest';
import { MAX_STEPS, readRequest } from '../src/request/read.ts';
import type { Step } from '../src/request/read.ts';
import { tinyCompany } from './helpers.ts';

const company = tinyCompany();

function steps(text: string): Step[] {
  const reading = readRequest(text, company);
  if (!reading.ok) throw new Error(reading.problem);
  return reading.steps;
}

describe('reading a request', () => {
  it('reads teams in the order they are named, each with its own part', () => {
    expect(steps('Research looks into tea kettles, then design makes a concept.')).toEqual([
      { team: 'research', task: 'looks into tea kettles' },
      { team: 'design', task: 'makes a concept' },
    ]);
  });

  it('follows the order written, not the order teams are defined in', () => {
    expect(steps('Design sketches a logo. Then research checks whether it is already taken.').map((s) => s.team)).toEqual(['design', 'research']);
  });

  it('does not treat an everyday use of a team name as naming the team', () => {
    expect(steps('Research looks into level design and art and design trends, then design makes a concept.')).toEqual([
      { team: 'research', task: 'looks into level design and art and design trends' },
      { team: 'design', task: 'makes a concept' },
    ]);
  });

  it('accepts "the … team" anywhere in a sentence', () => {
    expect(steps('We need a name. I want the research team to find five options and the design team to pick one.')).toEqual([
      { team: 'research', task: 'find five options' },
      { team: 'design', task: 'pick one' },
    ]);
  });

  it('understands hand-off phrases', () => {
    expect(steps('Research compares three kettles and hands it to design to draw the best one.')).toEqual([
      { team: 'research', task: 'compares three kettles' },
      { team: 'design', task: 'draw the best one' },
    ]);
    expect(steps('Research compares kettles. Send that over to design for a poster.').map((s) => s.team)).toEqual(['research', 'design']);
  });

  it('accepts aliases, any capitalisation, and list items', () => {
    expect(steps('1. RESEARCHERS: find sources\n2. Design: lay them out')).toEqual([
      { team: 'research', task: 'find sources' },
      { team: 'design', task: 'lay them out' },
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
    expect(steps('Find three sources on kettles, research team.')).toEqual([{ team: 'research', task: 'Find three sources on kettles' }]);
  });

  it('explains what to do when no team is named', () => {
    const reading = readRequest('Please write something nice about kettles.', company);
    expect(reading.ok).toBe(false);
    if (!reading.ok) {
      expect(reading.problem).toContain('No team is named');
      expect(reading.problem).toContain('Research, Design');
    }
  });

  it('refuses a chain longer than the limit', () => {
    const chain = Array.from({ length: MAX_STEPS + 1 }, (_, i) => `then ${i % 2 === 0 ? 'research' : 'design'} does part ${i}`).join(', ');
    const reading = readRequest(chain, company);
    expect(reading.ok).toBe(false);
    if (!reading.ok) expect(reading.problem).toContain(`${MAX_STEPS}`);
  });
});
