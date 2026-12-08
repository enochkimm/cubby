import { describe, expect, it } from 'vitest';
import marketing from '../examples/marketing-studio/company.ts';
import { tourFor } from '../site/src/tour/stops.ts';
import { defineCompany } from '../src/company/define.ts';
import { tinyCompany } from './helpers.ts';

describe('the guided tour', () => {
  const standard = defineCompany({ name: 'Standard Co', about: 'Uses the standard teams.' });

  it('opens and closes on the whole office, and visits the front desk and then every team in the order work reaches them', () => {
    const tour = tourFor(standard);
    expect(tour.map((stop) => stop.team)).toEqual([null, 'front-desk', 'research', 'strategy', 'design', 'writing', 'development', 'operations', null]);
    expect(tour[0]?.text).toContain('Standard Co has no human staff');
  });

  it('says in its first words that everyone in the office is an AI agent', () => {
    const [first] = tourFor(standard);
    expect(first?.title).toBe('Everyone here is an AI agent');
    expect(first?.text).toContain('no human staff');
  });

  it('tells the flow in order: where it starts, who goes first, and who carries it on', () => {
    const stop = (team: string) => tourFor(standard).find((s) => s.team === team);
    expect(stop('front-desk')).toMatchObject({ title: 'It starts at the front desk', text: expect.stringContaining('Noor reads your request') });
    expect(stop('research')).toMatchObject({ title: 'Research goes first', text: 'They find out what is true. Every claim needs a link. Quill checks it before it leaves.' });
    expect(stop('strategy')).toMatchObject({ title: 'Then Strategy', text: expect.stringContaining('Noor grades the work from Research and carries it here.') });
    expect(stop('writing')).toMatchObject({ title: 'Writing waits its turn', text: expect.stringContaining('It starts from the same work as Design.') });
    expect(stop('development')).toMatchObject({ title: 'Development waits its turn', text: expect.stringContaining('None of it has been run.') });
    expect(stop('operations')?.text).toContain('the work from Design, Writing and Development');
  });

  it('keeps every stop short enough to read at a glance', () => {
    for (const company of [standard, marketing]) {
      for (const stop of tourFor(company)) {
        expect(stop.text.split(/\s+/).length).toBeLessThanOrEqual(34);
        expect(stop.title.split(/\s+/).length).toBeLessThanOrEqual(7);
      }
    }
  });

  it('uses a company\'s own team names and people', () => {
    const tour = tourFor(marketing);
    expect(tour.map((s) => s.team)).toEqual([null, 'front-desk', 'research', 'strategy', 'design', 'writing', 'development', 'operations', null]);
    expect(tour.find((s) => s.team === 'research')?.title).toBe('Insight goes first');
    expect(tour.find((s) => s.team === 'writing')?.text).toContain('the same work as Creative. They draft the words. They never send anything. Colette checks it before it leaves.');
    expect(tour.at(-1)?.text).toContain('and by Greta');
  });

  it('works for a company with no front desk, and gives a team that is on no route a stop of its own', () => {
    const [research, design] = tinyCompany().teams;
    if (!research || !design) throw new Error('unreachable');
    const extra = { id: 'legal', name: 'Legal', does: 'Reads the small print.', members: [{ name: 'Lou', title: 'Counsel', personality: 'Careful.' }] };
    const tour = tourFor(tinyCompany({ teams: [research, design, extra] }));

    expect(tour.map((stop) => stop.team)).toEqual([null, 'research', 'design', 'legal', null]);
    expect(tour.find((stop) => stop.team === 'design')?.text).toContain('It starts from what Research finished.');
    expect(tour.find((stop) => stop.team === 'legal')?.text).toBe('It starts from what Design finished. Reads the small print.');
    expect(tour.at(-1)?.text).toBe('Every piece is checked by its own team, and every job has a spending cap. Now pick a request and watch them take it.');
  });
});
