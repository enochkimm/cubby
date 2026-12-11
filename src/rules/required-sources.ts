/**
 * A link as it is compared: without the punctuation a sentence leaves after it, without a
 * closing slash, in lower case, and with `http` read as `https`. Two spellings of one
 * address come out the same. A search can return a page under one scheme and a writer cite
 * it under the other, and that is one source, not a second page nobody found.
 */
export function sameLink(link: string): string {
  return link
    .replace(/[.,;:!?]+$/u, '')
    .replace(/\/$/u, '')
    .toLowerCase()
    .replace(/^http:/u, 'https:');
}

/** The distinct web links in a piece of work, each as `sameLink` gives it. */
export function linksIn(text: string): string[] {
  const links = text.match(/https?:\/\/[^\s<>"'`\])]+/giu) ?? [];
  return [...new Set(links.map(sameLink))];
}

/**
 * Counts the distinct web links in a piece of work.
 *
 * On its own this proves a source was given, not that the source is real or says what the
 * text claims. When the job can search the web, `checkRules` goes further and accepts only
 * links a search returned (see search/ledger.ts). Whether a page supports the claim beside
 * it is still for the checker, and a person, to judge.
 */
export function countSources(text: string): number {
  return linksIn(text).length;
}
