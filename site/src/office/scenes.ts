import type { TeamKind } from '../../../src/company/types.ts';

/**
 * What is in each kind of team's room, and where. Every kind has a scene of its own: a
 * different centrepiece in a different place, with the team standing round it differently,
 * so that the rooms can be told apart by their shape and not only by their colour.
 *
 * A scene is drawn on a floor 5.2 wide and 4.6 deep. `u` runs from the left wall to the open
 * right-hand edge, and `v` from the back wall to the open front. Nothing here draws anything:
 * layout.ts turns a scene into a room, and pieces.ts builds the furniture it names.
 */

/** The size of the floor a scene is drawn on. */
export const SCENE = { width: 5.2, depth: 4.6 };

export type PieceName =
  | 'book-wall'
  | 'reading-table'
  | 'globe'
  | 'cabinet'
  | 'round-table'
  | 'chart-board'
  | 'water-cooler'
  | 'floor-lamp'
  | 'easel'
  | 'plinth'
  | 'paint-cart'
  | 'plant'
  | 'writing-desk'
  | 'low-shelf'
  | 'armchair'
  | 'paper-stacks'
  | 'screen-desk'
  | 'racks'
  | 'whiteboard'
  | 'beanbag'
  | 'packing-table'
  | 'card-board'
  | 'boxes'
  | 'pallet'
  | 'plain-desk'
  | 'bookcase';

/** A piece of furniture and the patch of floor it fills: u0, u1, v0, v1. */
export interface Piece {
  what: PieceName;
  at: [number, number, number, number];
  /** Which way it faces, in radians. 0 is towards the front. */
  turn?: number;
  /** A round piece keeps people off a circle and not the square round it. */
  round?: boolean;
  /** True for the piece that carries the lead's lamp. */
  lit?: boolean;
}

/** Somewhere a member stands. `way` is how to walk there from the open floor, when a straight line would cross furniture. */
export interface Spot {
  u: number;
  v: number;
  facing: number;
  way?: [number, number][];
}

export interface Scene {
  pieces: Piece[];
  lead: Spot;
  /** Where the first three teammates stand. */
  teammates: [Spot, Spot, Spot];
  checker: Spot;
  /** Where the checker stands to go over the draft with the lead. */
  visit: Spot;
  rug: { u: number; v: number; r: number };
  /** The ring the team gathers in: its centre, and how far across and how deep it is. */
  ring: { u: number; v: number; across: number; deep: number };
  /** A patch of open floor where someone with nothing to do may wander: u0, u1, v0, v1. */
  stroll: [number, number, number, number];
  /** How far along the front the coordinator stands when they come in that way. */
  frontStop: number;
  /** Where along the back wall the board of saved work hangs. */
  board: number;
  /** Where the lamp hangs. */
  lamp: [number, number];
}

/** A library: a wall of books, a long table to read at, and a globe. */
const research: Scene = {
  pieces: [
    { what: 'book-wall', at: [1.3, 3.9, 0.06, 0.52] },
    { what: 'reading-table', at: [2.3, 4.1, 1.75, 2.45], lit: true },
    { what: 'globe', at: [0.15, 1.05, 2.45, 3.35], round: true },
    { what: 'cabinet', at: [4.5, 5.1, 0.12, 0.72] },
  ],
  lead: { u: 3.2, v: 1.2, facing: 0, way: [[1.8, 2.9], [1.8, 1.25]] },
  teammates: [
    { u: 1.65, v: 1.15, facing: 0.3 },
    { u: 1.5, v: 2.25, facing: 0.6 },
    { u: 0.55, v: 1.75, facing: 0.5 },
  ],
  checker: { u: 4.35, v: 3.55, facing: -0.5 },
  visit: { u: 4.15, v: 1.2, facing: -Math.PI / 2, way: [[4.6, 3.0], [4.6, 1.5]] },
  rug: { u: 2.75, v: 3.5, r: 1.05 },
  ring: { u: 2.75, v: 3.6, across: 0.9, deep: 0.6 },
  stroll: [2.2, 3.3, 3.2, 3.6],
  frontStop: 1.2,
  board: 4.45,
  lamp: [3.2, 2.1],
};

/** A meeting room: one round table in the middle with everyone at it, and a chart on the wall. */
const strategy: Scene = {
  pieces: [
    { what: 'round-table', at: [1.8, 3.4, 1.7, 3.3], round: true, lit: true },
    { what: 'chart-board', at: [3.3, 4.9, 0.06, 0.56] },
    { what: 'floor-lamp', at: [0.15, 0.6, 1.4, 1.85], round: true },
    { what: 'water-cooler', at: [4.6, 5.1, 3.5, 4.0] },
  ],
  lead: { u: 2.6, v: 1.05, facing: 0 },
  teammates: [
    { u: 1.15, v: 2.5, facing: 1.0 },
    { u: 3.75, v: 3.85, facing: -0.7 },
    { u: 1.3, v: 1.1, facing: 0.5 },
  ],
  checker: { u: 4.05, v: 2.6, facing: -1.0 },
  visit: { u: 3.55, v: 1.2, facing: -Math.PI / 2, way: [[4.2, 1.7]] },
  rug: { u: 2.6, v: 2.5, r: 1.5 },
  ring: { u: 2.6, v: 2.5, across: 1.3, deep: 1.3 },
  stroll: [4.25, 4.7, 1.2, 1.8],
  frontStop: 1.2,
  board: 1.9,
  lamp: [2.6, 2.5],
};

/** A studio with no desk: an easel, a low table of samples laid out to be looked at, and paint. */
const design: Scene = {
  pieces: [
    { what: 'easel', at: [1.25, 2.3, 0.3, 1.25] },
    { what: 'plinth', at: [2.9, 4.3, 2.3, 2.95], lit: true },
    { what: 'paint-cart', at: [0.2, 0.8, 1.7, 2.3] },
    { what: 'plant', at: [4.55, 5.1, 3.6, 4.15], round: true },
  ],
  lead: { u: 2.75, v: 0.95, facing: 0.5 },
  teammates: [
    { u: 3.6, v: 1.75, facing: 0 },
    { u: 1.25, v: 2.75, facing: 0.7 },
    { u: 0.6, v: 3.5, facing: 0.6 },
  ],
  checker: { u: 4.6, v: 1.5, facing: -0.6 },
  visit: { u: 3.7, v: 0.75, facing: -Math.PI / 2 },
  rug: { u: 1.9, v: 3.5, r: 1.05 },
  ring: { u: 1.85, v: 3.6, across: 0.85, deep: 0.6 },
  stroll: [1.5, 2.2, 3.4, 3.8],
  frontStop: 3.6,
  board: 4.1,
  lamp: [3.6, 2.6],
};

/** A study: a writing desk with a typewriter, a chair to read in, and manuscripts on the floor. */
const writing: Scene = {
  pieces: [
    { what: 'writing-desk', at: [1.5, 3.1, 1.75, 2.35], lit: true },
    { what: 'low-shelf', at: [3.3, 4.9, 0.06, 0.5] },
    { what: 'armchair', at: [3.6, 4.7, 3.0, 3.9], turn: -0.5 },
    { what: 'floor-lamp', at: [4.7, 5.1, 2.5, 2.9], round: true },
    { what: 'paper-stacks', at: [0.2, 0.9, 2.6, 3.4] },
  ],
  lead: { u: 2.3, v: 1.15, facing: 0, way: [[3.6, 2.5], [3.6, 1.3]] },
  teammates: [
    { u: 0.6, v: 2.0, facing: 0.6 },
    { u: 1.45, v: 2.9, facing: 0.4 },
    { u: 0.7, v: 4.0, facing: 0.6 },
  ],
  checker: { u: 4.15, v: 1.6, facing: -0.5 },
  visit: { u: 3.25, v: 1.2, facing: -Math.PI / 2 },
  rug: { u: 2.2, v: 3.4, r: 1.05 },
  ring: { u: 2.2, v: 3.4, across: 0.85, deep: 0.6 },
  stroll: [2.0, 2.5, 3.2, 3.6],
  frontStop: 3.35,
  board: 1.9,
  lamp: [2.3, 2.0],
};

/** Two people at one long desk with a screen each, a row of racks, and somewhere to flop. */
const development: Scene = {
  pieces: [
    { what: 'screen-desk', at: [1.7, 3.5, 1.8, 2.45], lit: true },
    { what: 'racks', at: [4.45, 5.05, 0.2, 1.4], turn: -Math.PI / 2 },
    { what: 'whiteboard', at: [1.0, 2.6, 0.06, 0.5] },
    { what: 'beanbag', at: [0.25, 0.95, 3.1, 3.8], round: true },
  ],
  lead: { u: 2.1, v: 1.2, facing: 0, way: [[1.2, 2.9], [1.2, 1.3]] },
  teammates: [
    { u: 3.1, v: 1.2, facing: 0, way: [[4.0, 2.95], [4.0, 1.3]] },
    { u: 0.6, v: 2.3, facing: 0.6 },
    { u: 4.5, v: 2.2, facing: -0.6 },
  ],
  checker: { u: 4.3, v: 3.3, facing: -0.5 },
  visit: { u: 1.15, v: 1.25, facing: Math.PI / 2, way: [[1.2, 2.9]] },
  rug: { u: 2.7, v: 3.55, r: 1.05 },
  ring: { u: 2.7, v: 3.6, across: 0.85, deep: 0.6 },
  stroll: [2.3, 3.1, 3.3, 3.7],
  frontStop: 1.1,
  board: 3.55,
  lamp: [2.6, 2.1],
};

/** A packing room: a bench to pack on, boxes stacked up and on a pallet, and a board of what is next. */
const operations: Scene = {
  pieces: [
    { what: 'packing-table', at: [1.2, 3.0, 1.6, 2.4], lit: true },
    { what: 'card-board', at: [1.6, 3.2, 0.06, 0.5] },
    { what: 'boxes', at: [4.0, 5.05, 0.15, 1.1] },
    { what: 'pallet', at: [3.9, 4.9, 3.2, 4.0] },
    { what: 'cabinet', at: [0.15, 0.7, 1.4, 2.0], turn: Math.PI / 2 },
  ],
  lead: { u: 2.1, v: 1.05, facing: 0, way: [[3.5, 2.9], [3.5, 1.2]] },
  teammates: [
    { u: 4.35, v: 1.75, facing: -0.3 },
    { u: 0.7, v: 2.65, facing: 0.7 },
    { u: 0.65, v: 3.6, facing: 0.6 },
  ],
  checker: { u: 4.45, v: 2.7, facing: -0.7 },
  visit: { u: 3.1, v: 1.05, facing: -Math.PI / 2, way: [[3.5, 2.9], [3.5, 1.15]] },
  rug: { u: 2.4, v: 3.5, r: 1.0 },
  ring: { u: 2.4, v: 3.55, across: 0.85, deep: 0.6 },
  stroll: [2.0, 2.8, 3.3, 3.7],
  frontStop: 1.0,
  board: 3.7,
  lamp: [2.1, 2.0],
};

/** For a team that says no kind: a desk, a bookcase and a plant. */
const plain: Scene = {
  pieces: [
    { what: 'plain-desk', at: [2.4, 4.0, 1.8, 2.4], lit: true },
    { what: 'bookcase', at: [1.2, 2.7, 0.06, 0.5] },
    { what: 'plant', at: [4.5, 5.05, 0.2, 0.75], round: true },
  ],
  lead: { u: 3.2, v: 1.2, facing: 0, way: [[1.9, 2.9], [1.9, 1.25]] },
  teammates: [
    { u: 1.4, v: 1.25, facing: 0.3 },
    { u: 0.7, v: 2.6, facing: 0.6 },
    { u: 4.55, v: 2.0, facing: -0.5 },
  ],
  checker: { u: 4.35, v: 3.55, facing: -0.5 },
  visit: { u: 4.2, v: 1.25, facing: -Math.PI / 2, way: [[4.6, 3.0], [4.6, 1.6]] },
  rug: { u: 2.5, v: 3.5, r: 1.05 },
  ring: { u: 2.5, v: 3.6, across: 0.85, deep: 0.6 },
  stroll: [2.0, 3.0, 3.3, 3.7],
  frontStop: 1.0,
  board: 4.3,
  lamp: [3.2, 2.1],
};

const SCENES: Partial<Record<TeamKind, Scene>> = { research, strategy, design, writing, development, operations };

export function sceneFor(kind: TeamKind | undefined): Scene {
  return (kind && SCENES[kind]) || plain;
}
