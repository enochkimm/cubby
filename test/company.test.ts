import { describe, expect, it } from 'vitest';
import { CompanyError, DEFAULT_BUDGET, DEFAULT_MODEL, defineCompany } from '../src/company/define.ts';
import { coordinatorOf, positionOf, rolesOf, workingTeams } from '../src/company/roles.ts';
import { standardTeams } from '../src/company/template.ts';
import type { CompanyInput } from '../src/company/types.ts';

const valid: CompanyInput = { name: 'Tiny Co', about: 'Exists for tests.' };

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
  it('needs only a name and an "about" to get the seven standard teams, their rules and their route', () => {
    const company = defineCompany(valid);
    expect(company.teams.map((t) => t.id)).toEqual(['front-desk', 'research', 'strategy', 'design', 'writing', 'development', 'operations']);
    expect(company.route).toEqual(['research', 'strategy', ['design', 'writing', 'development'], 'operations']);
    expect(company.rules.map((r) => r.kind)).toEqual(['required-sources', 'required-phrase', 'guideline', 'guideline', 'required-phrase']);
    expect(company.budget).toEqual(DEFAULT_BUDGET);
    expect(company.model).toBe(DEFAULT_MODEL);
    expect(company.slug).toBe('tiny-co');
  });

  it('gives the standard teams eighteen members, each with a title and a personality', () => {
    const members = standardTeams().flatMap((t) => t.members);
    expect(members).toHaveLength(18);
    expect(new Set(members.map((m) => m.name)).size).toBe(18);
    for (const member of members) expect(member.title && member.personality).toBeTruthy();
  });

  it('lets a company rename, restaff or drop a standard team, and keeps the team\'s id and kind', () => {
    const teams = standardTeams({
      research: { name: 'Player Research' },
      writing: { members: [{ name: 'Zed', title: 'Writer', personality: 'Dry.' }] },
      operations: false,
    });
    expect(teams.map((t) => t.name)).toEqual(['Front Desk', 'Player Research', 'Strategy', 'Design', 'Writing', 'Development']);
    expect(teams.find((t) => t.name === 'Player Research')).toMatchObject({ id: 'research', kind: 'research' });
    expect(teams.find((t) => t.id === 'writing')?.members.map((m) => m.name)).toEqual(['Zed']);
  });

  it('drops a team from the default route and the standard rules when the company drops the team', () => {
    const company = defineCompany({ ...valid, teams: standardTeams({ strategy: false, writing: false }) });
    expect(company.route).toEqual(['research', ['design', 'development'], 'operations']);
    expect(defineCompany({ ...valid, teams: standardTeams({ writing: false, development: false }) }).route).toEqual(['research', 'strategy', 'design', 'operations']);
    expect(company.rules.some((r) => r.teams?.includes('strategy'))).toBe(false);
  });

  it('turns the bannedWords shorthand into a rule for every team', () => {
    const company = defineCompany({ ...valid, bannedWords: ['synergy'] });
    expect(company.rules).toContainEqual(expect.objectContaining({ kind: 'banned-words', words: ['synergy'] }));
  });

  it('keeps a budget the file sets, and fills in the half it leaves out', () => {
    expect(defineCompany({ ...valid, budget: { perJobUsd: 1 } }).budget).toEqual({ perJobUsd: 1, perMonthUsd: DEFAULT_BUDGET.perMonthUsd });
  });

  it('reports every problem at once', () => {
    const problems = problemsOf({ ...valid, name: '', budget: { perJobUsd: 0 }, rules: [{ kind: 'banned-words', words: [], why: 'x' }] });
    expect(problems.length).toBe(3);
  });

  it('refuses a team with nobody on it, and a member with no title or personality', () => {
    const problems = problemsOf({
      ...valid,
      teams: [
        { id: 'a', name: 'A', does: 'x', members: [] },
        { id: 'b', name: 'B', does: 'x', members: [{ name: 'Bo', title: '', personality: '' }] },
      ],
      route: [],
    });
    expect(problems).toContainEqual(expect.stringContaining('at least one member'));
    expect(problems).toContainEqual(expect.stringContaining('needs a "title"'));
    expect(problems).toContainEqual(expect.stringContaining('needs a "personality"'));
  });

  it('refuses two teams a request could not tell apart', () => {
    const [desk, research] = standardTeams();
    if (!desk || !research) throw new Error('unreachable');
    const problems = problemsOf({ ...valid, teams: [research, { ...research, id: 'lab', name: 'Lab', aliases: ['Research'] }], route: [] });
    expect(problems).toContainEqual(expect.stringContaining('names both'));
  });

  it('refuses a rule or a route that points at a team that does not exist, or routes through the front desk', () => {
    expect(problemsOf({ ...valid, rules: [{ kind: 'required-sources', atLeast: 1, why: 'x', teams: ['legal'] }] })).toContainEqual(expect.stringContaining('"legal"'));
    expect(problemsOf({ ...valid, route: ['research', 'legal'] })).toContainEqual(expect.stringContaining('"legal"'));
    expect(problemsOf({ ...valid, route: ['front-desk', 'research'] })).toContainEqual(expect.stringContaining('cannot be a stop'));
  });

  it('refuses a company that is only a front desk', () => {
    expect(problemsOf({ ...valid, teams: standardTeams().slice(0, 1), route: [] })).toContainEqual(expect.stringContaining('besides the front desk'));
  });

  it('refuses a per-job cap above the monthly cap', () => {
    expect(problemsOf({ ...valid, budget: { perJobUsd: 10, perMonthUsd: 5 } })).toHaveLength(1);
  });
});

describe('roles on a team', () => {
  const company = defineCompany(valid);
  const team = (id: string) => {
    const found = company.teams.find((t) => t.id === id);
    if (!found) throw new Error(`no team ${id}`);
    return found;
  };

  it('makes the first member the lead and the last the checker', () => {
    const { lead, checker, teammates } = rolesOf(team('research'));
    expect([lead.name, teammates.map((m) => m.name), checker?.name]).toEqual(['Mara', ['Kofi'], 'Quill']);
    expect(team('research').members.map((m) => positionOf(team('research'), m))).toEqual(['lead', 'member', 'checker']);
  });

  it('gives a team of two a lead and a checker, and a team of one only a lead', () => {
    expect(rolesOf(team('writing'))).toMatchObject({ lead: { name: 'Pell' }, checker: { name: 'Ines' }, teammates: [] });
    expect(rolesOf(team('front-desk'))).toMatchObject({ lead: { name: 'Noor' }, checker: undefined, teammates: [] });
  });

  it('finds the coordinator, and leaves its team out of the teams that do the work', () => {
    expect(coordinatorOf(company)?.member.name).toBe('Noor');
    expect(workingTeams(company).map((t) => t.id)).toEqual(['research', 'strategy', 'design', 'writing', 'development', 'operations']);
  });
});
