/** The most that fits on the line under a room's name at the size it is painted. */
const ROOM = 40;

/**
 * What is painted on the floor under a room's name: the title of the latest piece of work
 * the team has saved, so a look across the office shows what each room has produced. Earlier
 * pieces are counted after it.
 */
export function captionFor(titles: string[]): string {
  const latest = titles.at(-1);
  if (!latest) return 'No work yet';
  const more = titles.length > 1 ? `  +${titles.length - 1}` : '';
  const room = ROOM - more.length;
  const title = latest.length <= room ? latest : `${latest.slice(0, room - 1).trimEnd()}…`;
  return `“${title}”${more}`;
}
