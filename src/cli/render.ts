import path from 'node:path';
import { coordinatorOf, positionOf, rolesOf } from '../company/roles.ts';
import type { Company, Team } from '../company/types.ts';
import type { Stamped } from '../events.ts';
import type { Phase } from '../model/types.ts';
import type { Step } from '../request/read.ts';
import { bold, clip, cyan, dim, dollars, green, red, usd, wrap, yellow } from './style.ts';

const DID: Record<Phase, string> = {
  route: 'chose the teams',
  plan: 'split the work',
  part: 'finished a piece',
  draft: 'wrote the draft',
  review: 'reviewed the draft',
  revise: 'revised the draft',
  grade: 'graded the work',
  redo: 'reworked it',
  summary: 'wrote the summary',
};

const DOING: Record<Phase, string> = {
  route: 'is choosing the teams',
  plan: 'is splitting the work',
  part: 'is working',
  draft: 'is writing the draft',
  review: 'is reviewing the draft',
  revise: 'is revising',
  grade: 'is grading the work',
  redo: 'is reworking it',
  summary: 'is writing the summary',
};

const widthOf = (out: NodeJS.WriteStream) => Math.min(out.columns ?? 100, 110);

/** Prints a request and how it was read: which teams, in what order, each with its part. */
export function printReading(company: Company, request: string, steps: Step[], out: NodeJS.WriteStream = process.stdout, route?: 'named' | 'default'): void {
  const width = widthOf(out);
  const nameOf = (id: string) => company.teams.find((t) => t.id === id)?.name ?? id;
  const teamWidth = Math.max(...steps.map((s) => nameOf(s.team).length));

  out.write(`\n  ${bold(company.name)}\n`);
  for (const part of wrap(`"${request}"`, width - 4)) out.write(`  ${dim(part)}\n`);
  // A request that names no team is narrowed by the coordinator once the job starts, so these are the most it can be.
  const chooser = route === 'default' ? coordinatorOf(company)?.member.name : undefined;
  out.write(chooser ? `\n  No team is named, so ${chooser} will choose from these ${steps.length} when the job starts\n` : `\n  Read as ${steps.length} ${steps.length === 1 ? 'step' : 'steps'}\n`);
  // On the default route every team is given the whole request, so only the order is worth showing.
  const sameTask = steps.length > 1 && steps.every((s) => s.task === steps[0]?.task);
  steps.forEach((step, i) => {
    // Teams that share a stage start from the same hand-off.
    const together = steps[i - 1]?.stage === step.stage ? dim('(from the same hand-off)  ') : '';
    const task = sameTask ? '' : dim(clip(step.task, width - teamWidth - 10 - (together ? 26 : 0)));
    out.write(`    ${i + 1}  ${nameOf(step.team).padEnd(teamWidth + 2)}${together}${task}`.trimEnd() + '\n');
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
  options: { workspace?: string; showReading?: boolean; route?: 'named' | 'default'; out?: NodeJS.WriteStream } = {},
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
  const roleOf = (teamId: string, name: string) => {
    const team = teamOf(teamId);
    const member = team?.members.find((m) => m.name === name);
    return team && member ? positionOf(team, member) : 'member';
  };
  const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

  return (event) => {
    switch (event.type) {
      case 'job-started':
        if (options.showReading !== false) printReading(company, event.request, event.steps, out, options.route);
        break;

      case 'routed':
        line();
        if (event.route === 'chosen') {
          const chosen = (event.steps ?? []).map((step) => teamOf(step.team)?.name ?? step.team);
          line(chosen.length > 0 ? `  ${dim(`No team was named, so ${event.by ?? 'the coordinator'} chose: `)}${bold(chosen.join(', '))}${dim('.')}` : `  ${dim(`No team was named, and ${event.by ?? 'the coordinator'} judged that `)}${bold('no team is needed')}${dim('.')}`);
          if (event.why) line(`  ${dim(event.why)}`);
        } else {
          line(`  ${dim(event.route === 'default' ? `No team was named, so ${event.by ?? 'the company'} sends it down the default route.` : `${event.by ?? 'The engine'} follows the order the request names.`)}`);
        }
        break;

      case 'step-started': {
        line();
        const next = event.upNext.map((id) => teamOf(id)?.name ?? id).join(', ');
        line(`  ${cyan(String(event.step))}  ${bold(teamOf(event.team)?.name ?? event.team)}${next ? dim(`  (${next} up next, from the same hand-off)`) : ''}`);
        break;
      }

      case 'speaking':
        if (live) {
          clearPending();
          out.write(`     ${dim(`${event.member} ${DOING[event.phase]}…`)}`);
          pending = true;
        }
        break;

      case 'spoke': {
        calls += 1;
        // The plan, the review, the grade and the choice of teams are shown by the events that follow them.
        if (event.phase === 'plan' || event.phase === 'review' || event.phase === 'grade' || event.phase === 'route') break;
        const role = event.phase === 'summary' ? 'desk' : roleOf(event.team, event.member);
        said(event.member, role, `${DID[event.phase]}, ${words(event.text)} words`);
        break;
      }

      case 'assigned': {
        const team = teamOf(event.team);
        said(team ? rolesOf(team).lead.name : 'lead', 'lead', DID.plan);
        for (const a of event.assignments) detail(`${a.member}: ${a.task}`);
        break;
      }

      case 'reviewed': {
        const notes = event.notes.split('\n').filter((l) => l.trim());
        said(event.member, 'checker', event.verdict === 'approve' ? 'approved the draft' : `asked for ${notes.length || 'some'} ${notes.length === 1 ? 'change' : 'changes'}`);
        for (const note of notes.slice(0, 5)) detail(note);
        break;
      }

      case 'graded': {
        const notes = event.notes.split('\n').filter((l) => l.trim());
        said(event.by, 'desk', event.verdict === 'pass' ? 'graded it: pass' : 'graded it: redo, sent back once');
        if (event.verdict === 'redo') for (const note of notes.slice(0, 4)) detail(note);
        break;
      }

      case 'searched':
        said(event.member, 'search', `searched the web ${event.queries.length === 1 ? 'once' : `${event.queries.length} times`} and was shown ${event.found} ${event.found === 1 ? 'page' : 'pages'}`);
        for (const query of event.queries) detail(query);
        break;

      case 'image-made':
        row('image', `${options.workspace ? path.relative(options.workspace, event.file) : event.file}  ${dim(`about ${usd(event.usd)}`)}`, green);
        detail(event.brief);
        break;

      case 'image-skipped':
        row('image', 'not made', yellow);
        detail(event.reason);
        break;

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
        row('handed to', `${teamOf(event.to)?.name ?? event.to}${event.by ? dim(`  by ${event.by}`) : ''}`, cyan);
        break;

      case 'cost':
        break;

      case 'job-finished': {
        line();
        const summary = { done: green('Done'), blocked: red('Blocked'), stopped: yellow('Stopped'), failed: red('Failed') }[event.status];
        line(`  ${bold(summary)}${event.reason ? `  ${event.reason}` : ''}`);
        if (event.detail) line(`  ${dim(`What the provider said: ${event.detail}`)}`);
        line(`  ${dim('Cost'.padEnd(10))}${usd(event.usd)} of a ${dollars(company.budget.perJobUsd)} job cap, in ${calls} model ${calls === 1 ? 'call' : 'calls'}`);
        break;
      }
    }
  };
}
