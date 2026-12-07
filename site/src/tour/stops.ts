import { coordinatorOf, rolesOf, workingTeams } from '../../../src/company/roles.ts';
import type { Company, Team, TeamKind } from '../../../src/company/types.ts';

/** One stop on the guided tour: where the camera goes, and what is said there. */
export interface TourStop {
  /** The team whose room is shown, or null for the whole office. */
  team: string | null;
  title: string;
  text: string;
}

/** What each kind of team is for, in a sentence. A team with no kind is described by its own "does". */
const PURPOSE: Record<Exclude<TeamKind, 'front-desk'>, string> = {
  research: 'They find out what is true, with a link for every claim.',
  strategy: 'They turn the findings into a plan that ends in a call: go, maybe or no.',
  design: 'They decide what it looks like, and write the brief for any picture.',
  writing: 'They draft the words. They never send or publish anything.',
  operations: 'They turn the plan into steps. Anything that spends money or contacts someone waits for a person.',
};

/**
 * Writes the guided tour for a company: the whole office, the front desk, each team in the
 * order work reaches it on the default route, and the whole office again. The words come
 * from the company file, so a company with other teams and other people gets its own tour.
 */
export function tourFor(company: Company): TourStop[] {
  const coordinator = coordinatorOf(company);
  const teams = new Map(company.teams.map((team) => [team.id, team]));
  const known = (id: string): Team[] => {
    const team = teams.get(id);
    return team ? [team] : [];
  };

  // The route as stages of teams. Teams that are on no route still get a stop, last.
  const stages = company.route.map((stop) => (typeof stop === 'string' ? [stop] : stop).flatMap(known)).filter((stage) => stage.length > 0);
  const routed = new Set(stages.flat());
  for (const team of workingTeams(company)) if (!routed.has(team)) stages.push([team]);

  const stops: TourStop[] = [
    {
      team: null,
      title: `This is ${company.name}`,
      text: 'Every room is a team, and every figure in it is an AI team member with a job of their own. Follow one request from the door to finished work.',
    },
  ];

  if (coordinator) {
    const { team, member } = coordinator;
    stops.push({
      team: team.id,
      title: team.name,
      text: `It starts at the ${team.name.toLowerCase()}. ${member.name} reads every request and works out which teams it goes to, and in what order. ${member.name} does none of the teams' work.`,
    });
  }

  stages.forEach((stage, index) => {
    const before = stages[index - 1];
    stage.forEach((team, place) => {
      const sibling = stage[place - 1];
      const arrival = sibling
        ? `${team.name} starts from the same hand-off as ${sibling.name}, and waits its turn while ${sibling.name} works.`
        : !before
          ? `${team.name} receives it first.`
          : coordinator
            ? `${coordinator.member.name} grades the work from ${names(before)}, then carries it down the corridor to ${team.name}.`
            : `${team.name} is next, and starts from what ${names(before)} finished.`;
      stops.push({ team: team.id, title: team.name, text: `${arrival} ${whoDoesWhat(team)} ${team.kind && team.kind !== 'front-desk' ? PURPOSE[team.kind] : team.does}` });
    });
  });

  stops.push({
    team: null,
    title: 'That is the whole company',
    text: coordinator
      ? `Every piece of work is checked twice, by its team's own checker and by ${coordinator.member.name}, and every job has a ceiling on what it can spend. Now watch them take a request.`
      : 'Every piece of work is checked by its team\'s own checker, and every job has a ceiling on what it can spend. Now watch them take a request.',
  });
  return stops;
}

/** How a team divides its work, with its members' names. It depends only on how many there are. */
function whoDoesWhat(team: Team): string {
  const { lead, teammates, checker } = rolesOf(team);
  if (!checker) return `${lead.name} works alone.`;
  if (teammates.length === 0) return `${lead.name} writes it and ${checker.name} checks it.`;
  const others = list(teammates.map((m) => m.name));
  return `${lead.name} splits the work, ${others} ${teammates.length === 1 ? 'does' : 'each do'} a part, and ${checker.name} checks it before it leaves the room.`;
}

function names(teams: Team[]): string {
  return list(teams.map((team) => team.name));
}

function list(words: string[]): string {
  return words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
}
