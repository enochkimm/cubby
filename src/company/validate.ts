import type { CompanyInput, Rule, RouteStop, Team } from './types.ts';

const TEAM_ID = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

/**
 * Returns every problem in a company file, in plain words. All problems are collected rather
 * than stopping at the first, so one run of the validator is enough to fix the file.
 */
export function findProblems(input: CompanyInput, teams: Team[], rules: Rule[], route: RouteStop[]): string[] {
  const problems: string[] = [];

  if (!input.name?.trim()) problems.push('The company needs a name.');
  if (!input.about?.trim()) problems.push('The company needs an "about" sentence or two.');
  if (!Array.isArray(teams) || teams.length === 0) {
    problems.push('The company needs at least one team.');
    return problems;
  }
  if (teams.every((team) => team.kind === 'front-desk')) problems.push('The company needs at least one team besides the front desk, to do the work.');
  if (teams.filter((team) => team.kind === 'front-desk').length > 1) problems.push('Only one team can be the front desk.');

  const teamIds = new Set<string>();
  // Every way a request can name a team, mapped to the team that owns it.
  const spokenNames = new Map<string, string>();

  for (const team of teams) {
    const label = team.name?.trim() || team.id || '(unnamed team)';
    if (!TEAM_ID.test(team.id ?? '')) {
      problems.push(`Team "${label}": the id must be lowercase letters, digits and hyphens (for example "player-research").`);
    } else if (teamIds.has(team.id)) {
      problems.push(`Two teams share the id "${team.id}".`);
    }
    teamIds.add(team.id);

    if (!team.name?.trim()) problems.push(`Team "${label}" needs a name.`);
    if (!team.does?.trim()) problems.push(`Team "${label}" needs a "does" sentence.`);

    for (const spoken of namesFor(team)) {
      const key = spoken.toLowerCase();
      const owner = spokenNames.get(key);
      if (owner && owner !== team.id) {
        problems.push(`"${spoken}" names both the "${owner}" and "${team.id}" teams. A request could not tell them apart.`);
      }
      spokenNames.set(key, team.id);
    }

    problems.push(...memberProblems(team, label));
  }

  for (const stop of route) {
    for (const id of typeof stop === 'string' ? [stop] : stop) {
      const team = teams.find((t) => t.id === id);
      if (!team) problems.push(`The route names the team "${id}", which does not exist.`);
      else if (team.kind === 'front-desk') problems.push('The front desk coordinates the route and cannot be a stop on it.');
    }
  }

  for (const rule of rules) {
    for (const id of rule.teams ?? []) {
      if (!teamIds.has(id)) problems.push(`A ${rule.kind} rule names the team "${id}", which does not exist.`);
    }
    if (rule.kind === 'banned-words' && rule.words.filter((w) => w.trim()).length === 0) {
      problems.push('A banned-words rule has no words in it.');
    }
    if (rule.kind === 'required-sources' && !(Number.isInteger(rule.atLeast) && rule.atLeast >= 1)) {
      problems.push('A required-sources rule needs "atLeast" to be a whole number of 1 or more.');
    }
    if (rule.kind === 'required-phrase' && rule.anyOf.filter((p) => p.trim()).length === 0) {
      problems.push('A required-phrase rule has no phrases in it.');
    }
    if (rule.kind === 'guideline' && !rule.text.trim()) {
      problems.push('A guideline rule has no text.');
    }
  }

  const { perJobUsd, perMonthUsd } = input.budget ?? {};
  if (perJobUsd !== undefined && !(perJobUsd > 0)) problems.push('budget.perJobUsd must be more than 0.');
  if (perMonthUsd !== undefined && !(perMonthUsd > 0)) problems.push('budget.perMonthUsd must be more than 0.');
  if (perJobUsd !== undefined && perMonthUsd !== undefined && perJobUsd > perMonthUsd) {
    problems.push('budget.perJobUsd is larger than budget.perMonthUsd, so no job could ever use its full allowance.');
  }

  return problems;
}

/** The names a request can use for a team: its name, its id, and its aliases. */
export function namesFor(team: Team): string[] {
  const names = [team.name, team.id, team.id.replaceAll('-', ' '), ...(team.aliases ?? [])];
  return [...new Set(names.map((n) => n?.trim()).filter((n): n is string => !!n))];
}

function memberProblems(team: Team, label: string): string[] {
  const problems: string[] = [];
  const members = team.members ?? [];
  if (members.length === 0) problems.push(`Team "${label}" needs at least one member.`);

  const seen = new Set<string>();
  for (const member of members) {
    const name = member.name?.trim();
    if (!name) {
      problems.push(`Team "${label}" has a member with no name.`);
      continue;
    }
    if (seen.has(name.toLowerCase())) problems.push(`Team "${label}" has two members called "${name}".`);
    seen.add(name.toLowerCase());
    if (!member.title?.trim()) problems.push(`${name} on team "${label}" needs a "title".`);
    if (!member.personality?.trim()) problems.push(`${name} on team "${label}" needs a "personality".`);
  }
  return problems;
}
