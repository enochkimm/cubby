import { coordinatorOf, positionOf, rolesOf, workingTeams } from '../../../src/company/roles.ts';
import type { Company, Team } from '../../../src/company/types.ts';
import { SCENE, sceneFor } from './scenes.ts';
import type { PieceName, Spot } from './scenes.ts';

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

/** A circle of floor, for a round piece of furniture. */
export interface Round {
  x: number;
  z: number;
  r: number;
}

/** Where one member works. Distances are in metres, on the floor plane. */
export interface Desk extends Point {
  member: string;
  role: 'lead' | 'member' | 'checker';
  /** Which way the member faces at their place, in radians. 0 is towards the front of the office. */
  facing: number;
  /** How to walk here from the open floor, when a straight line would cross furniture. Walked in reverse to leave. */
  way: Point[];
}

/** A piece of furniture in a room: what it is, and the patch of floor it fills. */
export interface Furniture {
  what: PieceName;
  rect: Rect;
  turn: number;
  /** True for the piece that carries the lead's lamp. */
  lit: boolean;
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
  /** Every patch of floor that furniture stands on. Nobody stands or walks here. */
  obstacles: (Rect | Round)[];
  /** What a team's room has in it, which the front desk does not: see scenes.ts. */
  scene?: {
    furniture: Furniture[];
    rug: Round;
    /** Where each member stands when the team gathers, in the order of `desks`. */
    gather: Point[];
    /** Where the checker stands to go over the draft with the lead, and how to walk there. */
    visit: Desk;
    /** Open floor where someone with nothing to do may wander. */
    stroll: Rect;
    /** Where on the back wall the board of saved work hangs. */
    board: number;
    lamp: Point;
  };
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
/** How far in front of the front desk's seat its counter stands. */
export const DESK_AHEAD = 0.78;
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
 * What is in a room, and where its members stand, comes from the scene for its kind of team
 * (scenes.ts). Who is lead and who is checker comes from the order of the team's members,
 * as it does in the engine.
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

  // Five people fit in a scene. A bigger team gets a wider room, and the rest stand in the extra.
  const widthFor = (team: Team) => SCENE.width + Math.max(0, team.members.length - 5) * 0.9;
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
      const scene = sceneFor(team.kind);
      // A scene is drawn from the room's back left corner.
      const at = (u: number, v: number): Point => ({ x: x + u, z: back + v });
      const place = (spot: Spot): Point & { facing: number; way: Point[] } => ({ ...at(spot.u, spot.v), facing: spot.facing, way: (spot.way ?? []).map(([u, v]) => at(u, v)) });

      // Whoever comes in at the front stops on the threshold, clear of the rug where the team gathers.
      const front: Stop = { lane: rowIndex, outside: { x: x + scene.frontStop, z: lanes[rowIndex] ?? 0 }, inside: at(scene.frontStop, ROOM_DEPTH - 0.1), facing: Math.PI };
      // The doorway is at the left end of the back wall, which every scene keeps clear.
      const doorX = x + 0.1 + DOOR_WIDTH / 2;
      const door: Stop = { lane: rowIndex - 1, outside: { x: doorX, z: lanes[rowIndex - 1] ?? 0 }, inside: { x: doorX, z: back + 0.5 }, facing: 0.6 };

      const { lead, checker, teammates } = rolesOf(team);
      const desks: Desk[] = [{ member: lead.name, role: 'lead', ...place(scene.lead) }];
      teammates.forEach((member, index) => {
        // A scene has places for three teammates. Any more stand in a row in the extra width.
        const spot = scene.teammates[index] ?? { u: SCENE.width + 0.45 + (index - 3) * 0.9, v: 2.3, facing: -0.4 };
        desks.push({ member: member.name, role: positionOf(team, member), ...place(spot) });
      });
      if (checker) desks.push({ member: checker.name, role: 'checker', ...place(scene.checker) });

      const furniture: Furniture[] = scene.pieces.map((piece) => {
        const [u0, u1, v0, v1] = piece.at;
        return { what: piece.what, rect: { x0: x + u0, x1: x + u1, z0: back + v0, z1: back + v1 }, turn: piece.turn ?? 0, lit: piece.lit ?? false };
      });
      const obstacles = scene.pieces.map((piece, index): Rect | Round => {
        const rect = furniture[index]?.rect ?? { x0: 0, x1: 0, z0: 0, z1: 0 };
        return piece.round ? { x: (rect.x0 + rect.x1) / 2, z: (rect.z0 + rect.z1) / 2, r: Math.min(rect.x1 - rect.x0, rect.z1 - rect.z0) / 2 } : rect;
      });

      const ring = at(scene.ring.u, scene.ring.v);
      // A big team needs a rounder ring to stand shoulder to shoulder.
      const big = desks.length > 4;
      const across = big ? Math.max(scene.ring.across, 0.9) : scene.ring.across;
      const deep = big ? Math.max(scene.ring.deep, 0.75) : scene.ring.deep;
      const gather = desks.map((_, index) => {
        const angle = (index / desks.length) * Math.PI * 2 + Math.PI / 2;
        return { x: ring.x + Math.cos(angle) * across, z: ring.z + Math.sin(angle) * deep };
      });
      const [s0, s1, t0, t1] = scene.stroll;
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
        obstacles,
        scene: {
          furniture,
          rug: { ...at(scene.rug.u, scene.rug.v), r: scene.rug.r },
          gather,
          visit: { member: checker?.name ?? '', role: 'checker', ...place(scene.visit) },
          stroll: { x0: x + s0, x1: x + s1, z0: back + t0, z1: back + t1 },
          board: x + scene.board,
          lamp: at(scene.lamp[0], scene.lamp[1]),
        },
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
  const desks: Desk[] = team.members.slice(0, 1).map((member) => ({ member: member.name, role: 'lead', ...seat, facing: Math.PI / 2, way: [] }));
  const counter: Rect = { x0: seat.x + DESK_AHEAD - 0.3, x1: seat.x + DESK_AHEAD + 0.3, z0: z - 0.81, z1: z + 0.81 };
  const middle = (lobby.x0 + lobby.x1) / 2;
  const cubbies: Rect = { x0: middle - 1, x1: middle + 1, z0: lobby.z0, z1: lobby.z0 + 0.42 };
  return { team, x: (lobby.x0 + lobby.x1) / 2, z: z + 0.3, width: lobby.x1 - lobby.x0, depth: 4.4, desks, colour, row: lane, stops: [stop], obstacles: [counter, cubbies] };
}

/** How far a point is from a patch of floor, square or round. Zero when it is on it. */
export function clearance(point: Point, patch: Rect | Round): number {
  if ('r' in patch) return Math.max(0, Math.hypot(point.x - patch.x, point.z - patch.z) - patch.r);
  const dx = Math.max(patch.x0 - point.x, 0, point.x - patch.x1);
  const dz = Math.max(patch.z0 - point.z, 0, point.z - patch.z1);
  return Math.hypot(dx, dz);
}
