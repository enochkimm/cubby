import type { TeamKind } from '../../src/company/types.ts';

/**
 * The colours of the site, in one place. The same team colour is used for a team's room in
 * the office, its page, and its lines in the activity feed. Keep these in step with the
 * custom properties at the top of styles.css.
 */
export const INK = '#232733';
/** The base the office stands on. */
export const SLAB = '#f3f0e9';
export const WALL = '#ebe5d9';
export const WOOD = '#d2b991';

export const TEAM_COLOURS = ['#6f9a8d', '#c97b5a', '#4f6d8f', '#d2a64a', '#8a6f9a', '#7d8f5a'] as const;

/**
 * The coordinator's colour. It is far darker than any team colour, so the one person who
 * walks between rooms can be picked out wherever they are, and is never mistaken for a
 * member of the team they are visiting.
 */
export const COORDINATOR = '#2f3442';

/** A team's colour, by its place in the company. The front desk has a colour of its own. */
export function teamColour(index: number, kind?: TeamKind): string {
  if (kind === 'front-desk') return COORDINATOR;
  return TEAM_COLOURS[index % TEAM_COLOURS.length] ?? TEAM_COLOURS[0];
}
