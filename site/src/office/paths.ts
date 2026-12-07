import type { Floor, Room, Stop } from './layout.ts';

export interface Point {
  x: number;
  z: number;
}

export interface Trip {
  /** The points to walk through, ending just inside the room. */
  points: Point[];
  /** Which way to face on arrival. */
  facing: number;
  /** The way in that was used, so the walk back out can start from it. */
  stop: Stop;
}

/** How far outside the outermost rooms the side paths run. Near enough to pass between the rooms and the reception. */
const SIDE = 0.55;

/**
 * Works out how someone walks from the way in they are standing at to another room, along
 * the walkways.
 *
 * Walkways run in front of every row. Two ways in on the same walkway are joined by walking
 * along it. Two on different walkways are joined by going round the nearer end of the
 * office, which only happens in offices of three rows or more: with two rows, every room
 * has a way in from the one corridor between them.
 *
 * Of the ways into the room, the one that makes the shortest walk is used.
 */
export function tripTo(floor: Floor, from: Stop, to: Room): Trip {
  let best: { stop: Stop; points: Point[]; length: number } | undefined;

  for (const stop of to.stops) {
    const points: Point[] = [from.outside];
    if (stop.lane !== from.lane) {
      const leftWay = Math.abs(from.outside.x + floor.width / 2) + Math.abs(stop.outside.x + floor.width / 2);
      const rightWay = Math.abs(from.outside.x - floor.width / 2) + Math.abs(stop.outside.x - floor.width / 2);
      const sideX = (leftWay < rightWay ? -1 : 1) * (floor.width / 2 + SIDE);
      points.push({ x: sideX, z: from.outside.z }, { x: sideX, z: stop.outside.z });
    }
    points.push(stop.outside, stop.inside);

    const length = lengthOf([from.inside, ...points]);
    if (!best || length < best.length) best = { stop, points, length };
  }

  // Every room has at least its front way in, so there is always a best.
  const chosen = best ?? { stop: from, points: [from.inside] };
  return { points: chosen.points, facing: chosen.stop.facing, stop: chosen.stop };
}

export function lengthOf(points: Point[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (a && b) total += Math.hypot(b.x - a.x, b.z - a.z);
  }
  return total;
}
