import path from 'node:path';
import type { Company, Team } from '../company/types.ts';
import type { Stamped } from '../events.ts';
import type { Phase } from '../model/types.ts';
import type { Step } from '../request/read.ts';
import { bold, clip, cyan, dim, dollars, green, red, usd, wrap, yellow } from './style.ts';

const DID: Record<Phase, string> = {
  plan: 'split the work',
  part: 'finished a piece',
  draft: 'wrote the draft',
  review: 'reviewed the draft',
  revise: 'revised the draft',
};

const DOING: Record<Phase, string> = {
  plan: 'is splitting the work',
  part: 'is working',
  draft: 'is writing the draft',
  review: 'is reviewing the draft',
  revise: 'is revising',
};

const widthOf = (out: NodeJS.WriteStream) => Math.min(out.columns ?? 100, 110);

/** Prints a request and how it was read: which teams, in what order, each with its part. */
export function printReading(company: Company, request: string, steps: Step[], out: NodeJS.WriteStream = process.stdout): void {
  const width = widthOf(out);
  const nameOf = (id: string) => company.teams.find((t) => t.id === id)?.name ?? id;
  const teamWidth = Math.max(...steps.map((s) => nameOf(s.team).length));

  out.write(`\n  ${bold(company.name)}\n`);
  for (const part of wrap(`"${request}"`, width - 4)) out.write(`  ${dim(part)}\n`);
  out.write(`\n  Read as ${steps.length} ${steps.length === 1 ? 'step' : 'steps'}\n`);
  steps.forEach((step, i) => {
    out.write(`    ${i + 1}  ${nameOf(step.team).padEnd(teamWidth + 2)}${dim(clip(step.task, width - teamWidth - 10))}\n`);
  });
}

/**
 * Returns a function that prints a job to the terminal as it happens. It only reads events,
 * so the same output comes from a real run, the demo, or a saved event file.
 *
 * `showReading: false` leaves out the opening summary, for a caller that has already shown it.
 * Saved files are shown relative to `workspace`, which keeps the lines short; the caller
 * prints the folder itself at the end.
 */
export function terminalRenderer(
  company: Company,
  options: { workspace?: string; showReading?: boolean; out?: NodeJS.WriteStream } = {},
): (event: Stamped) => void {
  const out = options.out ?? process.stdout;
  const width = widthOf(out);
  const live = out.isTTY === true;
  const teamOf = (id: string): Team | undefined => company.teams.find((t) => t.id === id);
  // The first column holds a member's name or a label such as "house rule".
  const nameWidth = Math.max(...company.teams.flatMap((t) => t.members.map((m) => m.name.length)), 10);

  let calls = 0;
  let pending = false;

  // The "is working" line is temporary: it is erased when the member finishes.
  const clearPending = () => {
    if (pending) out.write('\r\u001b[2K');
    pending = false;
  };
  const line = (text = '') => {
    clearPending();
    out.write(`${text}\n`);
  };
  const row = (label: string, text: string, paint: (s: string) => string = (s) => s) =>
    line(`     ${paint(label.padEnd(nameWidth + 2))}${text}`);
  const said = (member: string, role: string, text: string) => row(member, `${dim(role.padEnd(9))}${text}`);
  const detail = (text: string) => {
    for (const part of wrap(text, width - nameWidth - 8)) line(`     ${' '.repeat(nameWidth + 2)}${dim(part)}`);
  };
  const roleOf = (teamId: string, member: string) => teamOf(teamId)?.members.find((m) => m.name === member)?.role ?? 'member';
  const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

  return (event) => {
    switch (event.type) {
      case 'job-started':
        if (options.showReading !== false) printReading(company, event.request, event.steps, out);
        break;

      case 'step-started':
        line();
        line(`  ${cyan(String(event.step))}  ${bold(teamOf(event.team)?.name ?? event.team)}`);
        break;

      case 'speaking':
        if (live) {
          clearPending();
          out.write(`     ${dim(`${event.member} ${DOING[event.phase]}…`)}`);
          pending = true;
        }
        break;

      case 'spoke': {
        calls += 1;
        // The plan and the review are shown by the events that follow them.
        if (event.phase === 'plan' || event.phase === 'review') break;
        const role = roleOf(event.team, event.member);
        said(event.member, role, `${DID[event.phase]}, ${words(event.text)} words`);
        break;
      }

      case 'assigned': {
        const lead = teamOf(event.team)?.members.find((m) => m.role === 'lead')?.name ?? 'lead';
        said(lead, 'lead', DID.plan);
        for (const a of event.assignments) detail(`${a.member}: ${a.task}`);
        break;
      }

      case 'reviewed': {
        const notes = event.notes.split('\n').filter((l) => l.trim());
        said(event.member, 'checker', event.verdict === 'approve' ? 'approved the draft' : `asked for ${notes.length || 'some'} ${notes.length === 1 ? 'change' : 'changes'}`);
        for (const note of notes.slice(0, 5)) detail(note);
        break;
      }

      case 'rule-broken':
        for (const v of event.violations) {
          row('house rule', event.stage === 'draft' ? 'broken by the draft, so it goes back to the lead' : 'still broken after revision', event.stage === 'draft' ? yellow : red);
          detail(v.message);
        }
        break;

      case 'work-saved': {
        const file = options.workspace ? path.relative(options.workspace, event.file) : event.file;
        if (event.status === 'done') row('saved', file, green);
        else row('blocked', `${file} (saved, marked blocked, not handed on)`, red);
        break;
      }

      case 'approval-asked': {
        const a = event.approval;
        const amount = a.usd !== undefined ? ` $${a.usd}` : '';
        row('approval', `${a.id} asks to ${a.kind}${amount}. Nothing happens until a person approves.`, yellow);
        detail(a.what);
        break;
      }

      case 'handed-off':
        row('handed to', teamOf(event.to)?.name ?? event.to, cyan);
        break;

      case 'cost':
        break;

      case 'job-finished': {
        line();
        const summary = { done: green('Done'), blocked: red('Blocked'), stopped: yellow('Stopped'), failed: red('Failed') }[event.status];
        line(`  ${bold(summary)}${event.reason ? `  ${event.reason}` : ''}`);
        line(`  ${dim('Cost'.padEnd(10))}${usd(event.usd)} of a ${dollars(company.budget.perJobUsd)} job cap, in ${calls} model ${calls === 1 ? 'call' : 'calls'}`);
        break;
      }
    }
  };
}
