import { loadCompany } from '../company/load.ts';
import { CostLog } from '../cost/log.ts';
import { fileStore } from '../store/files.ts';
import { workspaceFor } from '../workspace/paths.ts';
import { readOptions } from './options.ts';
import { bold, dim, dollars, usd } from './style.ts';

/** `npm run cubby -- costs`: this month's spending against the caps, and a line per job. */
export async function costsCommand(args: string[]): Promise<number> {
  const options = readOptions(args);
  const company = await loadCompany(options.company);
  const log = new CostLog(fileStore(workspaceFor(company, options.demo ? 'simulated' : 'real')));
  const entries = log.entries();

  console.log();
  console.log(`  ${bold(company.name)}  ${dim(options.demo ? 'costs of the demo run (simulated, nothing was charged)' : 'costs')}`);
  console.log(`  ${dim('This month'.padEnd(13))}${usd(log.spentInMonth(new Date()))} of a ${dollars(company.budget.perMonthUsd)} cap`);
  console.log(`  ${dim('Per job'.padEnd(13))}capped at ${dollars(company.budget.perJobUsd)}`);

  if (entries.length === 0) {
    console.log(`\n  ${dim('No model calls logged yet.')}\n`);
    return 0;
  }

  const jobs = new Map<string, { calls: number; usd: number }>();
  for (const entry of entries) {
    const job = jobs.get(entry.job) ?? { calls: 0, usd: 0 };
    jobs.set(entry.job, { calls: job.calls + 1, usd: job.usd + entry.usd });
  }

  const width = Math.max(...[...jobs.keys()].map((id) => id.length), 3);
  console.log();
  console.log(`  ${dim(`${'Job'.padEnd(width)}  ${'Calls'.padStart(5)}  Cost`)}`);
  for (const [id, job] of jobs) {
    console.log(`  ${id.padEnd(width)}  ${String(job.calls).padStart(5)}  ${usd(job.usd)}`);
  }
  console.log();
  return 0;
}
