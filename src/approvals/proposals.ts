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
  for (const match of text.matchAll(PROPOSAL_LINE)) {
    const kind = match[1]?.toLowerCase() === 'spend' ? 'spend' : 'send';
    const what = (match[3] ?? '').replace(/\*\*|__/g, '').trim();
    const amounts = kind === 'spend' ? [...(match[2] ?? '').matchAll(AMOUNT)].map((found) => Number(found[0].replaceAll(',', ''))).filter(Number.isFinite) : [];
    proposals.push(amounts.length > 0 ? { kind, what, usd: Math.max(...amounts) } : { kind, what });
  }
  return proposals;
}
