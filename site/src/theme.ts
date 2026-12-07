/**
 * The colours of the site, in one place. The same team colour is used for a team's room in
 * the office, its page, and its lines in the activity feed. Keep these in step with the
 * custom properties at the top of styles.css.
 */
export const PAPER = '#f3efe6';
export const INK = '#232733';
export const FLOOR = '#e7e1d4';
export const WALL = '#faf7f0';
export const WOOD = '#c8b08a';

export const TEAM_COLOURS = ['#6f9a8d', '#c97b5a', '#4f6d8f', '#d2a64a', '#8a6f9a', '#7d8f5a'] as const;

export function teamColour(index: number): string {
  return TEAM_COLOURS[index % TEAM_COLOURS.length] ?? TEAM_COLOURS[0];
}
