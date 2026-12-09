import { FIGURE_RADIUS, clearance } from './layout.ts';
import type { Point, Room } from './layout.ts';

/** How near furniture a walk may pass: a figure's radius, less a hair so that places set to exactly that can be reached. */
export const WALK_CLEAR = FIGURE_RADIUS - 0.02;
/** The floor is searched on a grid this fine. A step between two squares cannot dip much nearer furniture than its ends. */
const CELL = 0.06;
/** A square is open if it is this clear, which leaves room for that dip. */
const OPEN = WALK_CLEAR + CELL * 0.75;
/** How far apart a straight stretch is tested for furniture. */
const STEP = 0.05;

interface Grid {
  x0: number;
  z0: number;
  columns: number;
  rows: number;
  open: Uint8Array;
}

const grids = new WeakMap<Room, Grid>();

/**
 * Finds a way across a room that goes round its furniture and stays inside its walls. The
 * answer is the points to walk through after `from`, ending at `to`.
 *
 * The room's floor is a fine grid of squares, each open or not. A search spreads out from
 * the start over the open squares until it reaches the end, and the string of squares it
 * finds is then pulled tight, keeping only the corners. If the furniture leaves no way,
 * which the floor plan's tests rule out for the rooms it lays out, the answer is the
 * straight line.
 */
export function routeIn(room: Room, from: Point, to: Point): Point[] {
  const nearest = (point: Point) => Math.min(Infinity, ...room.obstacles.map((patch) => clearance(point, patch)));
  // Never nearer than the ends already are: someone who starts close to a table may walk away from it.
  const allowed = Math.min(WALK_CLEAR, nearest(from), nearest(to)) - 0.001;
  const clear = (a: Point, b: Point): boolean => {
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / STEP));
    for (let i = 0; i <= steps; i++) {
      if (nearest({ x: a.x + ((b.x - a.x) * i) / steps, z: a.z + ((b.z - a.z) * i) / steps }) < allowed) return false;
    }
    return true;
  };
  if (clear(from, to)) return [to];

  const grid = gridOf(room, nearest);
  const centre = (cell: number): Point => ({ x: grid.x0 + (cell % grid.columns) * CELL, z: grid.z0 + Math.floor(cell / grid.columns) * CELL });
  const start = openCellNear(grid, from, centre, clear);
  const end = openCellNear(grid, to, centre, clear);
  if (start < 0 || end < 0) return [to];

  // Spread out from the start, a square at a time, noting which square each was reached from.
  const cameFrom = new Int32Array(grid.open.length).fill(-1);
  cameFrom[start] = start;
  const queue = [start];
  for (let head = 0; head < queue.length && cameFrom[end] === -1; head++) {
    const cell = queue[head] ?? 0;
    const column = cell % grid.columns;
    const row = Math.floor(cell / grid.columns);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const c = column + dx;
        const r = row + dz;
        if ((dx === 0 && dz === 0) || c < 0 || r < 0 || c >= grid.columns || r >= grid.rows) continue;
        const next = r * grid.columns + c;
        if (!grid.open[next] || cameFrom[next] !== -1) continue;
        // A diagonal step may not cut the corner of something.
        if (dx !== 0 && dz !== 0 && (!grid.open[row * grid.columns + c] || !grid.open[r * grid.columns + column])) continue;
        cameFrom[next] = cell;
        queue.push(next);
      }
    }
  }
  if (cameFrom[end] === -1) return [to];

  const squares: Point[] = [to];
  for (let cell = end; cell !== start; cell = cameFrom[cell] ?? start) squares.unshift(centre(cell));
  squares.unshift(centre(start));

  // Pull the string tight: from each point, go straight to the furthest one that can be seen.
  const way: Point[] = [];
  let here = from;
  let index = 0;
  while (index < squares.length) {
    let reach = index;
    while (reach + 1 < squares.length && clear(here, squares[reach + 1] ?? here)) reach++;
    here = squares[reach] ?? to;
    way.push(here);
    index = reach + 1;
  }
  return way;
}

/** Which squares of a room's floor are open. Worked out once for each room. */
function gridOf(room: Room, nearest: (point: Point) => number): Grid {
  const known = grids.get(room);
  if (known) return known;
  // Walls stand behind and to the left. The front and the right are open, with a little room to step out.
  const x0 = room.x - room.width / 2 + 0.35;
  const z0 = room.z - room.depth / 2 + 0.35;
  const columns = Math.floor((room.width + 0.3 - 0.35) / CELL) + 1;
  const rows = Math.floor((room.depth + 0.35 - 0.35) / CELL) + 1;
  const open = new Uint8Array(columns * rows);
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) open[r * columns + c] = nearest({ x: x0 + c * CELL, z: z0 + r * CELL }) >= OPEN ? 1 : 0;
  const grid = { x0, z0, columns, rows, open };
  grids.set(room, grid);
  return grid;
}

/** The open square nearest a point that can be walked to from it in a straight line, or -1. */
function openCellNear(grid: Grid, point: Point, centre: (cell: number) => Point, clear: (a: Point, b: Point) => boolean): number {
  const column = Math.round((point.x - grid.x0) / CELL);
  const row = Math.round((point.z - grid.z0) / CELL);
  const reach = Math.ceil(0.7 / CELL);
  const near: { cell: number; far: number }[] = [];
  for (let r = Math.max(0, row - reach); r <= Math.min(grid.rows - 1, row + reach); r++) {
    for (let c = Math.max(0, column - reach); c <= Math.min(grid.columns - 1, column + reach); c++) {
      const cell = r * grid.columns + c;
      if (grid.open[cell]) near.push({ cell, far: Math.hypot(c - (point.x - grid.x0) / CELL, r - (point.z - grid.z0) / CELL) });
    }
  }
  near.sort((a, b) => a.far - b.far);
  for (const { cell } of near) if (clear(point, centre(cell))) return cell;
  return -1;
}
