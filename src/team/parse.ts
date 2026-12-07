import type { Member } from '../company/types.ts';
import type { Assignment, Verdict } from '../events.ts';

/**
 * Reads the structured parts of a model's reply. Replies are asked for as plain lines rather
 * than JSON because models write lines reliably, and each reader here has a safe answer for
 * a reply it cannot read.
 */

const DEFAULT_PIECE = 'Take the part of this job that best fits your focus.';

/**
 * Reads the lead's split of the work: one "Name: task" line per teammate.
 * If no line can be read, every teammate gets a general instruction, so the team still works
 * together rather than the job failing on formatting.
 */
export function parseAssignments(reply: string, teammates: Member[]): Assignment[] {
  const lines = reply.split('\n');
  const assignments: Assignment[] = [];
  for (const member of teammates) {
    // Allows for a list marker and bold around the name, which models often add.
    const name = member.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(`^[\\s\\-*•\\d.)]*\\**${name}\\**\\s*[:—–-]\\s*\\**\\s*(.+)$`, 'iu');
    for (const line of lines) {
      const task = pattern.exec(line)?.[1]?.trim();
      if (task) {
        assignments.push({ member: member.name, task });
        break;
      }
    }
  }
  return assignments.length > 0 ? assignments : teammates.map((m) => ({ member: m.name, task: DEFAULT_PIECE }));
}

/**
 * Reads the checker's verdict from the first line of the review.
 * A review with no readable verdict counts as "revise": when in doubt the work gets another
 * pass, never a free one.
 */
export function parseReview(reply: string): { verdict: Verdict; notes: string } {
  const lines = reply.trim().split('\n');
  const match = /verdict\s*:\s*\**\s*(approve|revise)/iu.exec(lines[0] ?? '');
  if (!match) return { verdict: 'revise', notes: reply.trim() };

  const verdict: Verdict = match[1]?.toLowerCase() === 'approve' ? 'approve' : 'revise';
  return { verdict, notes: lines.slice(1).join('\n').trim() };
}

/** The first Markdown heading, or failing that the opening words of the task. */
export function titleOf(work: string, task: string): string {
  const heading = /^#\s+(.+)$/mu.exec(work);
  if (heading?.[1]) return heading[1].trim();
  const words = task.split(/\s+/).slice(0, 8).join(' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}
