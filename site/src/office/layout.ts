import { positionOf, rolesOf } from '../../../src/company/roles.ts';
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

/** A place where someone from outside a room stops to hand something in or look the work over. */
export interface Stop {
  /** Which walkway it is reached from: 0 is the corridor in front of the back row, and so on forwards. */
  lane: number;
  /** Where to stand on the walkway, in line with the way in. */
  outside: { x: number; z: number };
  /** Where to stand just inside the room. */
  inside: { x: number; z: number };
  /** Which way to face once inside, in radians. */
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
  /**
   * Ways in. Every room is open at the front. A room with a corridor behind it also has a
   * doorway in its back wall, so the corridor reaches the rooms on both of its sides.
   */
  stops: Stop[];
  /** Where the doorway in the back wall is, if the room has one: its centre and width along x. */
  backDoor?: { x: number; width: number };
}

export interface Floor {
  rooms: Room[];
  rows: number;
  width: number;
  depth: number;
  /** The z of each walkway's centre line. One runs in front of every row; the last is the open floor at the front. */
  lanes: number[];
}

const ROOM_DEPTH = 4.6;
/** Rooms in a row nearly touch, like compartments in a shelf. */
const GAP = 0.4;
/** Rows are a corridor apart, which is also where each room's name is painted. */
export const CORRIDOR = 2.3;
const DESK_SPACING = 1.55;
const MIN_ROOM_WIDTH = 5;
/** How far in front of the front row its walkway runs. */
const FRONT_LANE = 1.0;
const DOOR_WIDTH = 0.9;

/**
 * Lays out the office from the company file: one room per team, one desk per member.
 * Up to three teams share a row. A room is as wide as its team needs, and narrower rows are
 * stretched to line up with the widest, so a different company gives a different office.
 *
 * The lead works at the back in the middle with teammates either side. The checker stands
 * apart, at the front on the right, turned towards the others. Who is lead and who is
 * checker comes from the order of the team's members, as it does in the engine.
 */
export function layoutOffice(company: Company): Floor {
  const perRow = 3;
  const rows: Team[][] = [];
  for (let start = 0; start < company.teams.length; start += perRow) rows.push(company.teams.slice(start, start + perRow));

  const widthFor = (team: Team) => Math.max(MIN_ROOM_WIDTH, (team.members.length - 2) * DESK_SPACING + 3);
  const rowWidth = (row: Team[]) => row.reduce((sum, team) => sum + widthFor(team), 0) + GAP * (row.length - 1);
  const floorWidth = Math.max(...rows.map(rowWidth));
  const depth = rows.length * ROOM_DEPTH + (rows.length - 1) * CORRIDOR;

  const frontOf = (rowIndex: number) => -depth / 2 + ROOM_DEPTH + rowIndex * (ROOM_DEPTH + CORRIDOR);
  const lanes = rows.map((_, rowIndex) => frontOf(rowIndex) + (rowIndex < rows.length - 1 ? CORRIDOR / 2 : FRONT_LANE));

  const rooms: Room[] = [];
  rows.forEach((row, rowIndex) => {
    const stretch = (floorWidth - rowWidth(row)) / row.length;
    // Rows are centred on the origin so the camera can orbit the middle of the office.
    const z = -depth / 2 + ROOM_DEPTH / 2 + rowIndex * (ROOM_DEPTH + CORRIDOR);
    let x = -floorWidth / 2;
    for (const team of row) {
      const width = widthFor(team) + stretch;
      const cx = x + width / 2;
      const front: Stop = { lane: rowIndex, outside: { x: cx - 1.3, z: lanes[rowIndex] ?? 0 }, inside: { x: cx - 1.3, z: z + ROOM_DEPTH / 2 - 0.3 }, facing: Math.PI };
      // The doorway is at the left end of the back wall, clear of the desks and the pinboard.
      const doorX = x + 0.1 + DOOR_WIDTH / 2;
      const back: Stop = { lane: rowIndex - 1, outside: { x: doorX, z: lanes[rowIndex - 1] ?? 0 }, inside: { x: doorX, z: z - ROOM_DEPTH / 2 + 0.55 }, facing: 0.6 };
      rooms.push({
        team,
        x: cx,
        z,
        width,
        depth: ROOM_DEPTH,
        desks: desksFor(team, cx, z, width),
        colour: rooms.length % 6,
        row: rowIndex,
        stops: rowIndex > 0 ? [back, front] : [front],
        ...(rowIndex > 0 ? { backDoor: { x: doorX, width: DOOR_WIDTH } } : {}),
      });
      x += width + GAP;
    }
  });
  return { rooms, rows: rows.length, width: floorWidth, depth, lanes };
}

function desksFor(team: Team, cx: number, cz: number, width: number): Desk[] {
  const { lead, checker, teammates } = rolesOf(team);

  // Back row: teammates with the lead in the middle.
  const half = Math.ceil(teammates.length / 2);
  const backRow = [...teammates.slice(0, half), lead, ...teammates.slice(half)];
  const desks: Desk[] = backRow.map((member, i) => ({
    member: member.name,
    role: positionOf(team, member),
    // Shifted left a little, which leaves the right-hand side of the room for the checker.
    x: cx - 0.35 + (i - (backRow.length - 1) / 2) * DESK_SPACING,
    z: cz - ROOM_DEPTH / 2 + 1.15,
    facing: 0,
  }));
  if (checker) desks.push({ member: checker.name, role: 'checker', x: cx + width / 2 - 0.95, z: cz + ROOM_DEPTH / 2 - 1.35, facing: -0.5 });
  return desks;
}
