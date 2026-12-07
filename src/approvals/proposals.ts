/** Something a team is asking a person to approve, found in its finished work. */
export interface Proposal {
  kind: 'spend' | 'send';
  what: string;
  usd?: number;
}

// A list item that starts with [spend $40] or [send].
const PROPOSAL_LINE = /^\s*[-*]\s*\[(spend|send)(?:\s+\$?\s*([\d,]+(?:\.\d+)?))?\]\s*(.+?)\s*$/gimu;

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
 */
export function findProposals(text: string): Proposal[] {
  const proposals: Proposal[] = [];
  for (const match of text.matchAll(PROPOSAL_LINE)) {
    const kind = match[1]?.toLowerCase() === 'spend' ? 'spend' : 'send';
    const what = match[3] ?? '';
    const amount = match[2] ? Number(match[2].replaceAll(',', '')) : undefined;
    proposals.push(amount !== undefined && Number.isFinite(amount) ? { kind, what, usd: amount } : { kind, what });
  }
  return proposals;
}
