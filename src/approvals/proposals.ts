/** Something a team is asking a person to approve, found in its finished work. */
export interface Proposal {
  kind: 'spend' | 'send';
  what: string;
  usd?: number;
}

// A line that starts with [spend $40] or [send], after a list marker of any kind or none,
// a tick box, or bold. What else is in the brackets is read for an amount. A Markdown link
// whose text happens to start with one of the words is not a request.
const PROPOSAL_LINE = /^[ \t]*(?:[-*•]|\d+[.)])?[ \t]*(?:\[[ xX]\][ \t]*)?(?:\*\*|__)?\[(spend|send)\b([^\]\n]*)\](?!\()(?:\*\*|__)?[ \t]*[:—–-]?[ \t]*(.+?)[ \t]*$/gimu;
const AMOUNT = /\d[\d,]*(?:\.\d+)?/gu;

/**
 * Finds the approval requests in a piece of work.
 *
 * A team cannot buy or send anything itself. Its prompt tells it to ask instead, with list
 * items in this form, usually under a "Needs approval" heading:
 *
 *   - [spend $40] Commission two concept sketches from a freelance illustrator
 *   - [send] Post the announcement on the studio's public devlog
 *
 * The lines stay in the saved work, so a reader sees what was asked for next to the reasons.
 *
 * The amount is read loosely, because a request that goes unread is one the owner never
 * sees: "$40", "40 USD", "up to $40" and "$40-60" all count, and a range counts as its
 * larger end, since that is what approving it could cost.
 */
export function findProposals(text: string): Proposal[] {
  const proposals: Proposal[] = [];
  const marked = new Set<string>();
  for (const match of text.matchAll(PROPOSAL_LINE)) {
    marked.add(match[0].trim());
    const kind = match[1]?.toLowerCase() === 'spend' ? 'spend' : 'send';
    const what = (match[3] ?? '').replace(/\*\*|__/g, '').trim();
    const amounts = kind === 'spend' ? [...(match[2] ?? '').matchAll(AMOUNT)].map((found) => Number(found[0].replaceAll(',', ''))).filter(Number.isFinite) : [];
    proposals.push(amounts.length > 0 ? { kind, what, usd: Math.max(...amounts) } : { kind, what });
  }
  return [...proposals, ...unmarkedUnder(text, marked)];
}

// The heading a team is told to put its requests under, and where that section ends.
const SECTION = /^#{1,4}[ \t]*needs approval\b.*$/imu;
// Only an item at the margin. One set further in is part of the item above it.
const ITEM = /^ ?(?:[-*•]|\d+[.)])[ \t]+(.+?)[ \t]*$/u;

/**
 * Requests written under "Needs approval" without the marker. The heading already says what
 * they are, so each is taken as a request: to spend when it names a sum of money, and to
 * send otherwise. A line that says nothing is being asked for is left out.
 */
function unmarkedUnder(text: string, marked: Set<string>): Proposal[] {
  const heading = SECTION.exec(text);
  if (!heading) return [];
  const found: Proposal[] = [];
  for (const line of text.slice(heading.index + heading[0].length).split('\n')) {
    if (/^#{1,4}[ \t]/u.test(line)) break;
    const what = ITEM.exec(line)?.[1]?.replace(/\*\*|__/g, '').trim();
    if (!what || marked.has(line.trim()) || /^\[[^\]]*\]/u.test(what) || /^(?:none|nothing|n\/a|no approvals?)\b/iu.test(what)) continue;
    const sum = /[$€£][ \t]?(\d[\d,]*(?:\.\d+)?)/u.exec(what)?.[1];
    // With no sum named, the item's first word says which it is: "Spend, amount to be set" asks to spend.
    if (sum) found.push({ kind: 'spend', what, usd: Number(sum.replaceAll(',', '')) });
    else found.push({ kind: /^spend(?:ing)?\b/iu.test(what) ? 'spend' : 'send', what });
  }
  return found;
}
