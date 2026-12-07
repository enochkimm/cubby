import type { Company, Team } from '../../../src/company/types.ts';

/** Where one member sits. Distances are in metres, on the floor plane. */
export interface Desk {
  member: string;
  role: 'lead' | 'member' | 'checker';
  x: number;
  z: number;
  /** Which way the member faces at their place, in radians. 0 is towards the front of the room. */
  facing: number;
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
  /** 0 is the row furthest from the default view. */
  row: number;
}

export interface Floor {
  rooms: Room[];
  rows: number;
  width: number;
  depth: number;
}

const ROOM_DEPTH = 4.6;
/** Rooms in a row nearly touch, like compartments in a shelf. */
const GAP = 0.4;
/** Rows are a corridor apart, which is also where each room's name is painted. */
export const CORRIDOR = 2.3;
const DESK_SPACING = 1.55;
const MIN_ROOM_WIDTH = 4.6;

/**
 * Lays out the office from the company file: one room per team, one desk per member.
 * Up to three teams share a row. A room is as wide as its team needs, and narrower rows are
 * stretched to line up with the widest, so a different company gives a different office.
 *
 * The lead works at the back in the middle with teammates either side. The checker stands
 * apart, at the front on the right, turned towards the others.
 */
export function layoutOffice(company: Company): Floor {
  const perRow = 3;
  const rows: Team[][] = [];
  for (let start = 0; start < company.teams.length; start += perRow) rows.push(company.teams.slice(start, start + perRow));

  const widthFor = (team: Team) => Math.max(MIN_ROOM_WIDTH, (team.members.length - 2) * DESK_SPACING + 3);
  const rowWidth = (row: Team[]) => row.reduce((sum, team) => sum + widthFor(team), 0) + GAP * (row.length - 1);
  const floorWidth = Math.max(...rows.map(rowWidth));
  const depth = rows.length * ROOM_DEPTH + (rows.length - 1) * CORRIDOR;

  const rooms: Room[] = [];
  rows.forEach((row, rowIndex) => {
    const stretch = (floorWidth - rowWidth(row)) / row.length;
    // Rows are centred on the origin so the camera can orbit the middle of the office.
    const z = -depth / 2 + ROOM_DEPTH / 2 + rowIndex * (ROOM_DEPTH + CORRIDOR);
    let x = -floorWidth / 2;
    for (const team of row) {
      const width = widthFor(team) + stretch;
      rooms.push({ team, x: x + width / 2, z, width, depth: ROOM_DEPTH, desks: desksFor(team, x + width / 2, z, width), colour: rooms.length % 6, row: rowIndex });
      x += width + GAP;
    }
  });
  return { rooms, rows: rows.length, width: floorWidth, depth };
}

function desksFor(team: Team, cx: number, cz: number, width: number): Desk[] {
  const lead = team.members.find((m) => m.role === 'lead');
  const checker = team.members.find((m) => m.role === 'checker');
  const others = team.members.filter((m) => m.role === 'member');

  // Back row: teammates with the lead in the middle.
  const backRow = [...others.slice(0, Math.ceil(others.length / 2)), ...(lead ? [lead] : []), ...others.slice(Math.ceil(others.length / 2))];
  const desks: Desk[] = backRow.map((member, i) => ({
    member: member.name,
    role: member.role,
    // Shifted left a little, which leaves the right-hand side of the room for the checker.
    x: cx - 0.35 + (i - (backRow.length - 1) / 2) * DESK_SPACING,
    z: cz - ROOM_DEPTH / 2 + 1.15,
    facing: 0,
  }));
  if (checker) desks.push({ member: checker.name, role: 'checker', x: cx + width / 2 - 0.95, z: cz + ROOM_DEPTH / 2 - 1.35, facing: -0.5 });
  return desks;
}
