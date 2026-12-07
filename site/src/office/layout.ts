import type { Company, Team } from '../../../src/company/types.ts';

/** Where one member sits. Distances are in metres, on the floor plane. */
export interface Desk {
  member: string;
  role: 'lead' | 'member' | 'checker';
  x: number;
  z: number;
}

export interface Room {
  team: Team;
  /** Centre of the room. */
  x: number;
  z: number;
  width: number;
  depth: number;
  desks: Desk[];
  /** Index into the team colours, so a team keeps its colour everywhere on the site. */
  colour: number;
}

export interface Floor {
  rooms: Room[];
  width: number;
  depth: number;
}

const ROOM_DEPTH = 5;
const GAP = 1.2;
const DESK_SPACING = 1.7;

/**
 * Lays out the office from the company file: one room per team, one desk per member.
 * Up to three teams share one row; more than that wrap into rows that keep the floor roughly
 * square. A room is as wide as its team needs, so a different company gives a different office.
 *
 * The lead sits at the back in the middle with teammates either side; the checker sits apart,
 * at the front, facing the others.
 */
export function layoutOffice(company: Company): Floor {
  const count = company.teams.length;
  const perRow = count <= 3 ? count : Math.min(3, Math.ceil(Math.sqrt(count)));
  const rooms: Room[] = [];
  let z = 0;
  let floorWidth = 0;

  for (let start = 0; start < company.teams.length; start += perRow) {
    const row = company.teams.slice(start, start + perRow);
    const widths = row.map((team) => Math.max(5, (team.members.length - 1) * DESK_SPACING + 2.4));
    const rowWidth = widths.reduce((sum, w) => sum + w, 0) + GAP * (row.length - 1);
    floorWidth = Math.max(floorWidth, rowWidth);

    let x = -rowWidth / 2;
    row.forEach((team, i) => {
      const width = widths[i] ?? 5;
      rooms.push({ team, x: x + width / 2, z, width, depth: ROOM_DEPTH, desks: desksFor(team, x + width / 2, z), colour: (start + i) % 6 });
      x += width + GAP;
    });
    z += ROOM_DEPTH + GAP;
  }

  // Centre the rows on the origin so the camera can orbit the middle of the office.
  const depth = z - GAP;
  for (const room of rooms) {
    room.z -= depth / 2 - ROOM_DEPTH / 2;
    for (const desk of room.desks) desk.z -= depth / 2 - ROOM_DEPTH / 2;
  }
  return { rooms, width: floorWidth, depth };
}

function desksFor(team: Team, cx: number, cz: number): Desk[] {
  const lead = team.members.find((m) => m.role === 'lead');
  const checker = team.members.find((m) => m.role === 'checker');
  const others = team.members.filter((m) => m.role === 'member');

  // Back row: teammates with the lead in the middle.
  const backRow = [...others.slice(0, Math.ceil(others.length / 2)), ...(lead ? [lead] : []), ...others.slice(Math.ceil(others.length / 2))];
  const desks: Desk[] = backRow.map((member, i) => ({
    member: member.name,
    role: member.role,
    x: cx + (i - (backRow.length - 1) / 2) * DESK_SPACING,
    z: cz - ROOM_DEPTH / 2 + 1.3,
  }));
  if (checker) desks.push({ member: checker.name, role: 'checker', x: cx, z: cz + ROOM_DEPTH / 2 - 1.2 });
  return desks;
}
