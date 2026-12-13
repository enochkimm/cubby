import type { Member } from '../company/types.ts';
import type { Assignment, Verdict } from '../events.ts';

/**
 * Reads the structured parts of a model's reply. Replies are asked for as plain lines rather
 * than JSON because models write lines reliably, and each reader here has a safe answer for
 * a reply it cannot read.
 */

const DEFAULT_PIECE = 'Take the part of this job that best fits your focus.';

/**
 * Reads the lead's split of the work. It is asked for as one "Name: task" line per teammate,
 * and a model may give it other ways instead: a list, a table, the name in bold or with the
 * person's job after it, or the name as a heading with the task under it.
 *
 * Every teammate comes out with a piece. One the lead's reply has no readable line for gets
 * a general instruction, so the team still works together rather than someone sitting out,
 * or the job failing, over formatting. A name that is not on the team is ignored.
 */
export function parseAssignments(reply: string, teammates: Member[]): Assignment[] {
  const lines = reply.split('\n');
  return teammates.map((member) => ({ member: member.name, task: taskFor(member, lines) ?? DEFAULT_PIECE }));
}

function taskFor(member: Member, lines: string[]): string | undefined {
  const name = member.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // "Ben: dig", "- **Ben**: dig", "2. Ben (Digger) — dig", "@Ben - dig".
  const onOneLine = new RegExp(`^[\\s\\-*•\\d.)@>]*\\**${name}\\**(?:\\s*\\([^)]*\\))?\\**\\s*[:—–-]\\s*\\**\\s*(.+)$`, 'iu');
  // "| Ben | dig |"
  const inATable = new RegExp(`^\\s*\\|\\s*\\**${name}\\**\\s*\\|\\s*(.+?)\\s*\\|?\\s*$`, 'iu');
  // "### Ben" or "**Ben**" on a line of its own, with the task on the lines under it.
  const asAHeading = new RegExp(`^\\s*(?:#{1,4}\\s*|\\*\\*)${name}(?:\\s*\\([^)]*\\))?\\**\\s*:?\\s*$`, 'iu');

  for (const [at, line] of lines.entries()) {
    const task = (onOneLine.exec(line) ?? inATable.exec(line))?.[1]?.replace(/\*\*/g, '').trim();
    if (task) return task;
    if (asAHeading.test(line)) {
      const under: string[] = [];
      for (const next of lines.slice(at + 1)) {
        if (!next.trim() && under.length > 0) break;
        if (/^\s*(?:#{1,4}\s|\*\*[^*]+\*\*\s*:?\s*$)/u.test(next)) break;
        if (next.trim()) under.push(next.replace(/^[\s\-*•]+/u, '').trim());
      }
      if (under.length > 0) return under.join(' ');
    }
  }
  return undefined;
}

/** How far into a reply a ruling is looked for. A model may open with a line of its own first. */
const OPENING_LINES = 5;

/**
 * Finds a ruling such as "VERDICT: approve" near the top of a reply: the word after the
 * label, whatever follows it on that line, and the rest of the reply as notes.
 */
function ruling(reply: string, label: string): { word: string; rest: string; notes: string } | undefined {
  const lines = reply.trim().split('\n');
  const pattern = new RegExp(`^[\\s>#*_-]*${label}\\b[\\s*_:=—–-]*([a-z]+)(.*)$`, 'iu');
  let seen = 0;
  for (const [at, line] of lines.entries()) {
    if (!line.trim()) continue;
    const match = pattern.exec(line);
    if (match) return { word: (match[1] ?? '').toLowerCase(), rest: match[2] ?? '', notes: lines.slice(at + 1).join('\n').trim() };
    if (++seen >= OPENING_LINES) break;
  }
  return undefined;
}

/** "approve with changes" and "approve, but..." ask for changes, whatever the first word says. */
const WITH_CONDITIONS = /^[\w*]*\s*[,;:—–-]?\s*(?:with|but|once|after|if|pending|provided|subject|except|conditional)\b/iu;

/**
 * Reads the checker's verdict from the top of the review.
 * A review with no readable verdict counts as "revise": when in doubt the work gets another
 * pass, never a free one. So does an approval that comes with conditions.
 */
export function parseReview(reply: string): { verdict: Verdict; notes: string } {
  const found = ruling(reply, 'verdict');
  if (!found) return { verdict: 'revise', notes: reply.trim() };
  const approved = found.word.startsWith('approv') && !WITH_CONDITIONS.test(found.rest);
  // What was asked for on the verdict's own line is part of the notes the lead is given.
  return approved ? { verdict: 'approve', notes: found.notes } : { verdict: 'revise', notes: found.word.startsWith('approv') ? reply.trim() : found.notes };
}

/**
 * Reads a pass or a redo from the top of a reply, for the coordinator's grade. Anything
 * that is not plainly a pass is a redo, for the same reason as above.
 */
export function parseRuling(reply: string, label: string, pass: string): { passed: boolean; notes: string } {
  const found = ruling(reply, label);
  return found ? { passed: found.word.startsWith(pass), notes: found.notes } : { passed: false, notes: reply.trim() };
}

/**
 * A piece of work as it should be saved. A model asked for "the work and nothing else" may
 * still wrap it in a code fence or open with a line such as "Here is the revised draft:".
 * Both would show in the saved file and to the next team, so they are taken off. Only an
 * opening that is plainly not part of the work is removed.
 */
export function tidyWork(reply: string): string {
  let text = reply.trim();
  const fenced = /^```(?:markdown|md)?[ \t]*\n([\s\S]*?)\n```$/u.exec(text);
  if (fenced?.[1]) text = fenced[1].trim();

  const title = /^#\s+\S/mu.exec(text);
  if (title && title.index > 0) {
    const opening = text.slice(0, title.index).trim();
    const lines = opening.split('\n').filter((line) => line.trim());
    const chatty = /^(?:here(?:'s| is| are)|sure|okay|ok\b|certainly|below is|i(?:'ve| have)\b|revised)/iu.test(opening) || opening.endsWith(':');
    if (lines.length <= 2 && opening.length < 200 && chatty) text = text.slice(title.index).trim();
  }
  return text;
}

/**
 * The work's title: its first top-level heading, or a heading or bold line that opens it,
 * or failing that the opening words of the task.
 */
export function titleOf(work: string, task: string): string {
  const heading = /^#\s+(.+)$/mu.exec(work);
  if (heading?.[1]) return clean(heading[1]);
  const opening = /^(?:#{2,4}\s+(.+)|\*\*([^*\n]+)\*\*)\s*$/u.exec(work.trim().split('\n')[0] ?? '');
  const opened = opening?.[1] ?? opening?.[2];
  if (opened) return clean(opened);
  const words = task.split(/\s+/).slice(0, 8).join(' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function clean(title: string): string {
  return title.replace(/\*\*|__|`/g, '').replace(/\s+#+\s*$/u, '').trim();
}
