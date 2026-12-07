import { describe, expect, it } from 'vitest';
import marketing from '../examples/marketing-studio/company.ts';
import { tourFor } from '../site/src/tour/stops.ts';
import { defineCompany } from '../src/company/define.ts';
import { tinyCompany } from './helpers.ts';

describe('the guided tour', () => {
  const standard = defineCompany({ name: 'Standard Co', about: 'Uses the standard teams.' });

  it('opens and closes on the whole office, and visits the front desk and then every team in the order work reaches them', () => {
    const tour = tourFor(standard);
    expect(tour.map((stop) => stop.team)).toEqual([null, 'front-desk', 'research', 'strategy', 'design', 'writing', 'operations', null]);
    expect(tour[0]?.title).toBe('This is Standard Co');
  });

  it('tells the flow in order: where it starts, who receives it first, and who carries it on', () => {
    const text = (team: string) => tourFor(standard).find((stop) => stop.team === team)?.text ?? '';
    expect(text('front-desk')).toContain('It starts at the front desk. Noor reads every request');
    expect(text('research')).toContain('Research receives it first.');
    expect(text('strategy')).toContain('Noor grades the work from Research, then carries it down the corridor to Strategy.');
    expect(text('writing')).toContain('Writing starts from the same hand-off as Design, and waits its turn while Design works.');
    expect(text('operations')).toContain('the work from Design and Writing');
  });

  it('names who does what on a team, by its size', () => {
    const text = (team: string) => tourFor(standard).find((stop) => stop.team === team)?.text ?? '';
    expect(text('research')).toContain('Mara splits the work, Kofi does a part, and Quill checks it before it leaves the room.');
    expect(text('writing')).toContain('Pell writes it and Ines checks it.');
  });

  it('uses a company\'s own team names and people', () => {
    const tour = tourFor(marketing);
    expect(tour.map((stop) => stop.title).slice(1, -1)).toEqual(['Front Desk', 'Insight', 'Strategy', 'Creative', 'Copy', 'Production']);
    expect(tour.find((stop) => stop.team === 'writing')?.text).toContain('Imani splits the work, Rafa does a part, and Colette checks it');
    expect(tour.at(-1)?.text).toContain('and by Greta');
  });

  it('works for a company with no front desk, and gives a team that is on no route a stop of its own', () => {
    const [research, design] = tinyCompany().teams;
    if (!research || !design) throw new Error('unreachable');
    const extra = { id: 'legal', name: 'Legal', does: 'Reads the small print.', members: [{ name: 'Lou', title: 'Counsel', personality: 'Careful.' }] };
    const tour = tourFor(tinyCompany({ teams: [research, design, extra] }));

    expect(tour.map((stop) => stop.team)).toEqual([null, 'research', 'design', 'legal', null]);
    expect(tour.find((stop) => stop.team === 'design')?.text).toContain('Design is next, and starts from what Research finished.');
    expect(tour.find((stop) => stop.team === 'legal')?.text).toContain('Lou works alone. Reads the small print.');
    expect(tour.at(-1)?.text).not.toContain('checked twice');
  });
});
