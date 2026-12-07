import { ApprovalGate } from '../approvals/gate.ts';
import type { Approval } from '../approvals/gate.ts';
import { loadCompany } from '../company/load.ts';
import { fileStore } from '../store/files.ts';
import { workspaceFor } from '../workspace/paths.ts';
import { readOptions } from './options.ts';
import { bold, dim, green, red, yellow } from './style.ts';

const PAINT = { pending: yellow, approved: green, rejected: red } as const;

/**
 * `npm run cubby -- approvals`: lists what teams have asked for.
 * `approvals approve A1` and `approvals reject A1` record a decision.
 */
export async function approvalsCommand(args: string[]): Promise<number> {
  const options = readOptions(args);
  const company = await loadCompany(options.company);
  const gate = new ApprovalGate(fileStore(workspaceFor(company, options.demo ? 'simulated' : 'real')));
  const [action, id] = options.words;

  console.log();
  if (action === 'approve' || action === 'reject') {
    if (!id) throw new Error(`Say which one: npm run cubby -- approvals ${action} A1`);
    const decided = gate.decide(id, action === 'approve' ? 'approved' : 'rejected', 'command line');
    console.log(`  ${describe(decided)}`);
    if (decided.status === 'approved' && decided.kind !== 'run') {
      console.log(`  ${dim('Recorded. cubby does not carry it out: that part is yours.')}`);
    }
    console.log();
    return 0;
  }
  if (action) throw new Error(`Unknown action "${action}". Use "approve" or "reject".`);

  const all = gate.list();
  console.log(`  ${bold(company.name)}  ${dim(options.demo ? 'approvals from the demo run' : 'approvals')}`);
  if (all.length === 0) console.log(`  ${dim('Nothing has been asked for.')}`);
  for (const approval of all) console.log(`  ${describe(approval)}`);
  console.log();
  return 0;
}

function describe(a: Approval): string {
  const amount = a.usd !== undefined ? ` $${a.usd}` : '';
  const from = a.team ? `${a.team}: ` : '';
  return `${a.id.padEnd(4)}${PAINT[a.status](a.status.padEnd(9))} ${a.kind}${amount}  ${dim(from)}${a.what}`;
}
