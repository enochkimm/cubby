/**
 * A link as it is compared, so that two spellings of one address come out the same. A search
 * can return a page one way and a writer cite it another, and that is one source, not a
 * second page nobody found. Taken off or evened out:
 *
 *   - the punctuation or emphasis a sentence leaves after it, and a closing slash;
 *   - the part after "#", which points within a page and not at another one;
 *   - "utm_" and similar tags that say where a visitor came from;
 *   - "www.", upper and lower case, and `http` against `https`.
 *
 * The rest of the query is kept, since "?id=7" and "?id=8" are different pages.
 */
export function sameLink(link: string): string {
  const [address = '', query = ''] = link
    .replace(/#.*$/u, '')
    .replace(/[.,;:!?*_]+$/u, '')
    .toLowerCase()
    .replace(/^http:/u, 'https:')
    .replace(/^https:\/\/www\./u, 'https://')
    .split('?', 2);
  const kept = query.split('&').filter((part) => part && !/^(?:utm_[a-z]+|fbclid|gclid|ref|ref_src|source)=/u.test(part));
  return address.replace(/\/$/u, '') + (kept.length > 0 ? `?${kept.join('&')}` : '');
}

// An address runs to the next space, quote or closing bracket. A pair of round brackets
// inside it is part of it, as in a Wikipedia title such as "Unpacking_(video_game)".
const LINK = /https?:\/\/(?:[^\s<>"'`\]()]|\([^\s<>"'`\]()]*\))+/giu;

/** The distinct web links in a piece of work, each as `sameLink` gives it. */
export function linksIn(text: string): string[] {
  const links = text.match(LINK) ?? [];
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
