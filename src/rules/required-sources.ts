/**
 * Counts the distinct web links in a piece of work.
 *
 * This proves a source was given, not that the source is real or says what the text claims.
 * Judging that is the checker's job, and a person's.
 */
export function countSources(text: string): number {
  const links = text.match(/https?:\/\/[^\s<>"'`\])]+/giu) ?? [];
  const distinct = new Set(links.map((link) => link.replace(/[.,;:!?]+$/u, '').replace(/\/$/u, '').toLowerCase()));
  return distinct.size;
}
