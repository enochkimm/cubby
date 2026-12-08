import { coordinatorOf, rolesOf, workingTeams } from '../../../src/company/roles.ts';
import type { Company, Team, TeamKind } from '../../../src/company/types.ts';

/** One stop on the guided tour: where the camera goes, and what is said there. */
export interface TourStop {
  /** The team whose room is shown, or null for the whole office. */
  team: string | null;
  title: string;
  text: string;
}

/** What each kind of team is for, in as few words as will do. A team with no kind is described by its own "does". */
export const PURPOSE: Record<Exclude<TeamKind, 'front-desk'>, string> = {
  research: 'They find out what is true. Every claim needs a link.',
  strategy: 'They turn findings into a plan that ends in go, maybe or no.',
  design: 'They decide how it looks, and brief any picture.',
  writing: 'They draft the words. They never send anything.',
  development: 'They plan the build and write the code. None of it has been run.',
  operations: 'They turn the plan into steps. Spending waits for a person.',
};

/**
 * Writes the guided tour for a company: the whole office, the front desk, each team in the
 * order work reaches it on the default route, and the whole office again. The words come
 * from the company file, so a company with other teams and other people gets its own tour.
 *
 * Each stop is two or three short sentences, because a visitor reads a caption at a glance
 * or not at all. Who is on a team is left to the name tags over their heads.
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
      title: 'Everyone here is an AI agent',
      text: `${company.name} has no human staff. Each figure is an AI agent with one job. Follow a request through the office.`,
    },
  ];

  if (coordinator) {
    const { team, member } = coordinator;
    stops.push({
      team: team.id,
      title: 'It starts at the front desk',
      text: `${member.name} reads your request and decides which teams it goes to. ${member.name} does none of their work.`,
    });
  }

  stages.forEach((stage, index) => {
    const before = stages[index - 1];
    stage.forEach((team, place) => {
      const sibling = stage[place - 1];
      const title = sibling ? `${team.name} waits its turn` : !before ? `${team.name} goes first` : `Then ${team.name}`;
      const arrival = sibling
        ? `It starts from the same work as ${sibling.name}.`
        : !before
          ? ''
          : coordinator
            ? `${coordinator.member.name} grades the work from ${names(before)} and carries it here.`
            : `It starts from what ${names(before)} finished.`;
      const purpose = team.kind && team.kind !== 'front-desk' ? PURPOSE[team.kind] : team.does;
      stops.push({ team: team.id, title, text: [arrival, purpose, checkedBy(team)].filter(Boolean).join(' ') });
    });
  });

  stops.push({
    team: null,
    title: 'Checked twice, with a spending cap',
    text: coordinator
      ? `Every piece is checked by its own team and by ${coordinator.member.name}, then filed in the cubbies in the lobby. Every job has a spending cap. Now pick a request and watch them take it.`
      : 'Every piece is checked by its own team, and every job has a spending cap. Now pick a request and watch them take it.',
  });
  return stops;
}

/** Who checks a team's work before it leaves the room, if the team is big enough to have a checker. */
function checkedBy(team: Team): string {
  const { checker } = rolesOf(team);
  return checker ? `${checker.name} checks it before it leaves.` : '';
}

function names(teams: Team[]): string {
  return list(teams.map((team) => team.name));
}

function list(words: string[]): string {
  return words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
}
