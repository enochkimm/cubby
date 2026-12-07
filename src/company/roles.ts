import type { Company, Member, Team } from './types.ts';

/** Who does what on a team, worked out from the order its members are listed in. */
export interface Roles {
  lead: Member;
  /** Missing on a team of one. */
  checker: Member | undefined;
  /** Everyone between the lead and the checker. */
  teammates: Member[];
}

export function rolesOf(team: Team): Roles {
  const [lead, ...rest] = team.members;
  // defineCompany guarantees at least one member; this guards a Team built by hand.
  if (!lead) throw new Error(`The ${team.name} team has no members.`);
  return { lead, checker: rest.at(-1), teammates: rest.slice(0, -1) };
}

/** A member's position on their team, in one word, for labels. */
export function positionOf(team: Team, member: Member): 'lead' | 'member' | 'checker' {
  const { lead, checker } = rolesOf(team);
  return member === lead ? 'lead' : member === checker ? 'checker' : 'member';
}

/**
 * The team that coordinates the others, if the company has one: it routes requests, grades
 * finished work and writes the summary, and is never a stop on a route itself.
 */
export function coordinatorOf(company: Company): { team: Team; member: Member } | undefined {
  const team = company.teams.find((t) => t.kind === 'front-desk');
  const member = team?.members[0];
  return team && member ? { team, member } : undefined;
}

/** The teams that do the work, which is every team but the coordinator's. */
export function workingTeams(company: Company): Team[] {
  return company.teams.filter((team) => team.kind !== 'front-desk');
}
