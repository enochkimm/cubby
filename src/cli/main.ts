import { CompanyError } from '../company/define.ts';
import { appCommand } from './app.ts';
import { approvalsCommand } from './approvals.ts';
import { costsCommand } from './costs.ts';
import { demoCommand } from './demo.ts';
import { runCommand } from './run.ts';
import { plainError } from '../trouble/plain.ts';
import { bold, dim, red } from './style.ts';

const HELP = `
  ${bold('cubby')}  a small company of AI teams

  npm start                              the website on this computer, with a Start button
  npm run demo                           a full run with simulated replies: no key, nothing spent
  npm run cubby -- run "<request>"       a real run (needs ANTHROPIC_API_KEY, asks before spending)
  npm run cubby -- costs                 what has been spent this month
  npm run cubby -- approvals             what is waiting for a person
  npm run cubby -- approvals approve A1
  npm run cubby -- approvals reject A1

  Options
    --company <file>   the company file to use (default: examples/game-studio/company.ts)
    --demo             with costs or approvals: look at the demo run's files
    --yes              with run: approve the spend up front instead of being asked
    --fast             with demo: no pauses between replies
`;

/** Each command returns the process exit code. */
const commands: Record<string, (args: string[]) => Promise<number>> = {
  app: appCommand,
  demo: demoCommand,
  run: runCommand,
  costs: costsCommand,
  approvals: approvalsCommand,
};

const [name = 'help', ...args] = process.argv.slice(2);
const command = commands[name];

if (!command) {
  console.log(HELP);
  process.exitCode = name === 'help' || name === '--help' ? 0 : 1;
} else {
  try {
    process.exitCode = await command(args);
  } catch (error) {
    // A refused key or a service in trouble is told in plain words. A plain Error is a
    // problem the person can fix (a bad company file, a missing key), so only its message
    // is shown. Anything else is a bug and keeps its stack trace.
    const plain = plainError(error);
    if (plain) {
      console.error(`\n  ${red(plain.says)}\n  ${dim(`What the provider said: ${plain.detail}`)}\n`);
    } else if (error instanceof Error && (error instanceof CompanyError || error.name === 'Error')) {
      console.error(`\n  ${red(error.message)}\n`);
    } else {
      console.error(error);
    }
    process.exitCode = 1;
  }
}
