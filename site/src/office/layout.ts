import { coordinatorOf, positionOf, rolesOf, workingTeams } from '../../../src/company/roles.ts';
import type { Company, Team } from '../../../src/company/types.ts';

export interface Point {
  x: number;
  z: number;
}

/** A patch of floor with its sides along the axes. Furniture stands inside one; nobody stands in one. */
export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

/** Where one member works. Distances are in metres, on the floor plane. */
export interface Desk extends Point {
  member: string;
  role: 'lead' | 'member' | 'checker';
  /** True for the one place in a room that is behind the desk. Everyone else works standing. */
  seated: boolean;
  /** Which way the member faces at their place, in radians. 0 is towards the front of the office. */
  facing: number;
}

/** A place where someone from outside a room stops to hand something in or look the work over. */
export interface Stop {
  /** Which walkway it is reached from: 0 is the corridor in front of the back row, and so on forwards. */
  lane: number;
  /** Where to stand on the walkway, in line with the way in. */
  outside: Point;
  /** Where to stand just inside the room. */
  inside: Point;
  /** Which way to face once inside, in radians. */
  facing: number;
}

/** The three places in a room where a piece of furniture goes. A piece is fitted inside its place. */
export interface Slots {
  /** Against the back wall, facing the front: the large piece that says what the team does. */
  back: Rect;
  /** The back right corner. */
  corner: Rect;
  /** Along the open right-hand edge. */
  edge: Rect;
}

export interface Room {
  team: Team;
  /** Centre of the room. */
  x: number;
  z: number;
  width: number;
  depth: number;
  desks: Desk[];
  /** The team's place in the company file, which decides its colour everywhere on the site. */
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
  /** Where the room's furniture goes. The front desk has none. */
  slots?: Slots;
  /** Every patch of floor that furniture stands on, desks included. Nobody stands or walks here. */
  obstacles: Rect[];
}

export interface Floor {
  /** One room for each team that does the work, in the order the company lists them. */
  rooms: Room[];
  /**
   * The front desk, when the company has one. It is not a room: it is a counter in the lobby,
   * at the mouth of a corridor and facing down it, where the coordinator can reach every
   * team. It is described like a room so that it can be framed, walked to and clicked in the
   * same way.
   */
  reception?: Room;
  /** The lobby the reception stands in: a strip down the left of the office, from back to front. */
  lobby?: Rect;
  rows: number;
  /** How wide the rooms are together, not counting the lobby. They are centred on x = 0. */
  width: number;
  depth: number;
  /** The z of each walkway's centre line. One runs in front of every row; the last is the open floor at the front. */
  lanes: number[];
}

/** How much floor a standing figure takes up, as a radius. Figures differ; this is a broad one. */
export const FIGURE_RADIUS = 0.45;
/** How thick a room's walls are. They stand outside the room's own floor. */
export const WALL = 0.2;

const ROOM_DEPTH = 4.6;
/** Rooms in a row stand a little apart, each on a floor of its own. */
const GAP = 0.45;
/** Rows are a corridor apart, which is also where each room's name is painted. */
export const CORRIDOR = 2.3;
/** How far in front of a seat its desk stands. */
export const DESK_AHEAD = 0.78;
/** A room has one desk, wide enough for two screens. */
export const DESK_WIDTH = 1.6;
const DESK_HALF = { width: DESK_WIDTH / 2, depth: 0.29 };
/** How far to the left of the seat the way round the desk is. */
const AISLE = DESK_WIDTH / 2 + 0.5;
const MIN_ROOM_WIDTH = 5.2;
/** How far in front of the front row its walkway runs. */
const FRONT_LANE = 1.0;
const DOOR_WIDTH = 0.9;
const LOBBY_WIDTH = 3.2;

/**
 * Lays out the office from the company file: one room per working team, one desk per member,
 * and a lobby with the front desk in it. Up to three teams share a row, in the order the
 * company lists them, which is the order work reaches them on the default route. A room is
 * as wide as its team needs, and narrower rows are stretched to line up with the widest, so
 * a different company gives a different office.
 *
 * A room has one desk, and it is the lead's. Teammates work standing, each by a piece of the
 * room's furniture, and the checker stands apart at the front on the right, turned towards
 * the others. Who is lead and who is checker comes from the order of the team's members, as
 * it does in the engine.
 */
export function layoutOffice(company: Company): Floor {
  const teams = workingTeams(company);
  // Up to six rooms sit three to a row. A seventh makes rows of four, which keeps the office
  // to two rows and one corridor for as long as possible.
  const perRow = teams.length <= 6 ? 3 : 4;
  const rows: Team[][] = [];
  for (let start = 0; start < teams.length; start += perRow) rows.push(teams.slice(start, start + perRow));
  // A team's colour goes by its place in the company file, as it does on the rest of the site.
  const colourOf = (team: Team) => company.teams.indexOf(team);

  // Five people fit in the smallest room. A bigger team gets a wider one.
  const widthFor = (team: Team) => MIN_ROOM_WIDTH + Math.max(0, team.members.length - 5) * 0.9;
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
      const back = z - ROOM_DEPTH / 2;
      // Whoever comes in at the front stops on the threshold, clear of the rug where the team gathers.
      const front: Stop = { lane: rowIndex, outside: { x: cx - 1.2, z: lanes[rowIndex] ?? 0 }, inside: { x: cx - 1.2, z: z + ROOM_DEPTH / 2 - 0.1 }, facing: Math.PI };
      // The doorway is at the left end of the back wall, clear of the furniture and the pinboard.
      const doorX = x + 0.1 + DOOR_WIDTH / 2;
      const door: Stop = { lane: rowIndex - 1, outside: { x: doorX, z: lanes[rowIndex - 1] ?? 0 }, inside: { x: doorX, z: back + 0.5 }, facing: 0.6 };
      const desks = desksFor(team, cx, z, width);
      const slots: Slots = {
        back: { x0: cx - 1.35, x1: cx + 0.15, z0: back + 0.06, z1: back + 0.7 },
        corner: { x0: x + width - 1.0, x1: x + width - 0.08, z0: back + 0.08, z1: back + 0.7 },
        edge: { x0: x + width - 0.55, x1: x + width - 0.05, z0: z - 1.2, z1: z + 0.2 },
      };
      rooms.push({
        team,
        x: cx,
        z,
        width,
        depth: ROOM_DEPTH,
        desks,
        colour: colourOf(team),
        row: rowIndex,
        stops: rowIndex > 0 ? [door, front] : [front],
        ...(rowIndex > 0 ? { backDoor: { x: doorX, width: DOOR_WIDTH } } : {}),
        slots,
        obstacles: [...desks.filter((desk) => desk.seated).map(deskOf), slots.back, slots.corner, slots.edge],
      });
      x += width + GAP;
    }
  });

  const front = coordinatorOf(company)?.team;
  if (!front) return { rooms, rows: rows.length, width: floorWidth, depth, lanes };

  // The lobby runs down the left of the office, outside the left-hand rooms' walls.
  const right = -floorWidth / 2 - WALL;
  const lobby: Rect = { x0: right - LOBBY_WIDTH, x1: right, z0: -depth / 2, z1: depth / 2 };
  // The desk is at the mouth of the middle corridor. An office of one row has no corridor, so
  // it stands halfway down the lobby and is reached from the walkway in front.
  const lane = Math.floor((rows.length - 1) / 2);
  const walkway = lanes[lane] ?? 0;
  const reception = receptionFor(front, colourOf(front), lane, lobby, rows.length > 1 ? walkway - 0.7 : 0, walkway);
  return { rooms, reception, lobby, rows: rows.length, width: floorWidth, depth, lanes };
}

/**
 * The coordinator sits behind a counter, facing the rooms. The cubbies where finished work
 * is filed are on the lobby's back wall. The way out is round the near end of the counter
 * and then onto the walkway.
 */
function receptionFor(team: Team, colour: number, lane: number, lobby: Rect, z: number, walkway: number): Room {
  const seat = { x: lobby.x0 + 1.05, z };
  const stop: Stop = { lane, outside: { x: seat.x + 1.9, z: walkway }, inside: { x: seat.x, z: z + 2.3 }, facing: Math.PI / 2 };
  const desks: Desk[] = team.members.slice(0, 1).map((member) => ({ member: member.name, role: 'lead', seated: true, ...seat, facing: Math.PI / 2 }));
  const counter: Rect = { x0: seat.x + DESK_AHEAD - 0.3, x1: seat.x + DESK_AHEAD + 0.3, z0: z - 0.81, z1: z + 0.81 };
  const middle = (lobby.x0 + lobby.x1) / 2;
  const cubbies: Rect = { x0: middle - 1, x1: middle + 1, z0: lobby.z0, z1: lobby.z0 + 0.42 };
  return { team, x: (lobby.x0 + lobby.x1) / 2, z: z + 0.3, width: lobby.x1 - lobby.x0, depth: 4.4, desks, colour, row: lane, stops: [stop], obstacles: [counter, cubbies] };
}

function desksFor(team: Team, cx: number, cz: number, width: number): Desk[] {
  const { lead, checker, teammates } = rolesOf(team);
  const back = cz - ROOM_DEPTH / 2;
  const left = cx - width / 2;
  const right = cx + width / 2;

  // The lead is behind the desk, at the back and to the right of the middle.
  const desks: Desk[] = [{ member: lead.name, role: 'lead', seated: true, x: cx + 0.9, z: back + 1.15, facing: 0 }];

  // Teammates stand where the work is: by the big piece on the back wall, in front of the
  // desk on the right, and by the left wall. A team with more than three of them lines the
  // rest up along the left wall, which a wider room has space for.
  const places: (Point & { facing: number })[] = [
    { x: cx - 1.3, z: back + 1.3, facing: 0.2 },
    { x: right - 1.15, z: back + 2.75, facing: -0.4 },
    { x: left + 0.75, z: back + 2.6, facing: 0.5 },
  ];
  teammates.forEach((member, index) => {
    const place = places[index] ?? { x: left + 0.75, z: back + 2.6 + (index - 2) * 1.0, facing: 0.5 };
    desks.push({ member: member.name, role: positionOf(team, member), seated: false, ...place });
  });

  if (checker) desks.push({ member: checker.name, role: 'checker', seated: false, x: right - 1.0, z: cz + 1.4, facing: -0.5 });
  return desks;
}

/** The floor a seat's desk stands on. */
function deskOf(seat: Desk): Rect {
  return { x0: seat.x - DESK_HALF.width, x1: seat.x + DESK_HALF.width, z0: seat.z + DESK_AHEAD - DESK_HALF.depth, z1: seat.z + DESK_AHEAD + DESK_HALF.depth };
}

/** The middle of the rug, where a team gathers. */
export function rugOf(room: Room): Point {
  return { x: room.x - 0.2, z: room.z + 1.05 };
}

/**
 * The way from the open floor to the seat behind the desk: up past the left end of the desk,
 * then sideways. Walked in reverse to leave.
 */
export function wayToSeat(seat: Desk): Point[] {
  const aisle = seat.x - AISLE;
  return [
    { x: aisle, z: seat.z + DESK_AHEAD + DESK_HALF.depth + FIGURE_RADIUS + 0.05 },
    { x: aisle, z: seat.z },
  ];
}

/** Where each member stands when the team gathers: in a ring on the rug, in the order of the room's desks. */
export function huddleSpots(room: Room): Point[] {
  const rug = rugOf(room);
  const count = room.desks.length;
  // A big team needs a rounder ring to stand shoulder to shoulder.
  const deep = count > 4 ? 0.75 : 0.65;
  return room.desks.map((_, index) => {
    const angle = (index / count) * Math.PI * 2 + Math.PI / 2;
    return { x: rug.x + Math.cos(angle) * 0.9, z: rug.z + Math.sin(angle) * deep };
  });
}

/** Where the checker stands to go over the draft with the lead: beside the lead's seat, on the left. */
export function visitSpot(room: Room): Point | undefined {
  const lead = room.desks.find((desk) => desk.role === 'lead');
  return lead ? { x: lead.x - 1.05, z: lead.z + 0.1 } : undefined;
}

/** The open middle of a room, where someone with nothing to do may wander. */
export function strollArea(room: Room): Rect {
  return { x0: room.x - 0.95, x1: room.x + 0.55, z0: room.z + 0.4, z1: room.z + 1.0 };
}

/** How far a point is from a patch of floor. Zero when it is on it. */
export function clearance(point: Point, rect: Rect): number {
  const dx = Math.max(rect.x0 - point.x, 0, point.x - rect.x1);
  const dz = Math.max(rect.z0 - point.z, 0, point.z - rect.z1);
  return Math.hypot(dx, dz);
}
