import { describe, expect, it } from 'vitest';
import { CompanyError, DEFAULT_BUDGET, DEFAULT_MODEL, defineCompany } from '../src/company/define.ts';
import type { CompanyInput } from '../src/company/types.ts';

const valid: CompanyInput = {
  name: 'Tiny Co',
  about: 'Exists for tests.',
  teams: [
    {
      id: 'research',
      name: 'Research',
      does: 'Finds things out.',
      members: [
        { name: 'Ada', role: 'lead', focus: 'Summaries.' },
        { name: 'Ben', role: 'member', focus: 'Digging.' },
        { name: 'Cy', role: 'checker', focus: 'Sources.' },
      ],
    },
  ],
};

function problemsOf(input: CompanyInput): string[] {
  try {
    defineCompany(input);
    return [];
  } catch (error) {
    if (error instanceof CompanyError) return error.problems;
    throw error;
  }
}

describe('defining a company', () => {
  it('fills in a low budget, the cheapest model and a slug', () => {
    const company = defineCompany(valid);
    expect(company.budget).toEqual(DEFAULT_BUDGET);
    expect(company.model).toBe(DEFAULT_MODEL);
    expect(company.slug).toBe('tiny-co');
    expect(company.rules).toEqual([]);
  });

  it('keeps a budget the file sets, and fills in the half it leaves out', () => {
    expect(defineCompany({ ...valid, budget: { perJobUsd: 1 } }).budget).toEqual({ perJobUsd: 1, perMonthUsd: DEFAULT_BUDGET.perMonthUsd });
  });

  it('requires one lead, one checker and at least one other member', () => {
    const [team] = valid.teams;
    if (!team) throw new Error('unreachable');
    const problems = problemsOf({ ...valid, teams: [{ ...team, members: [{ name: 'Ada', role: 'lead', focus: 'x' }] }] });
    expect(problems).toContainEqual(expect.stringContaining('exactly one checker'));
    expect(problems).toContainEqual(expect.stringContaining('at least one member besides'));
  });

  it('reports every problem at once', () => {
    const problems = problemsOf({ ...valid, name: '', budget: { perJobUsd: 0 }, rules: [{ kind: 'banned-words', words: [], why: 'x' }] });
    expect(problems.length).toBe(3);
  });

  it('refuses two teams a request could not tell apart', () => {
    const [team] = valid.teams;
    if (!team) throw new Error('unreachable');
    const problems = problemsOf({ ...valid, teams: [team, { ...team, id: 'lab', name: 'Lab', aliases: ['Research'] }] });
    expect(problems).toContainEqual(expect.stringContaining('names both'));
  });

  it('refuses a rule that points at a team that does not exist', () => {
    const problems = problemsOf({ ...valid, rules: [{ kind: 'required-sources', atLeast: 1, why: 'x', teams: ['legal'] }] });
    expect(problems).toContainEqual(expect.stringContaining('"legal"'));
  });

  it('refuses a per-job cap above the monthly cap', () => {
    expect(problemsOf({ ...valid, budget: { perJobUsd: 10, perMonthUsd: 5 } })).toHaveLength(1);
  });
});
