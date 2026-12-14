import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadCompany } from '../company/load.ts';
import { higgsfieldFromEnv, imageUsdFromEnv } from '../images/higgsfield.ts';
import { limitImages } from '../images/limit.ts';
import { checkKey } from '../local/check-key.ts';
import { keysFound } from '../local/keys.ts';
import { LocalRuns } from '../local/runs.ts';
import type { Offer } from '../local/runs.ts';
import { startApp } from '../local/server.ts';
import { PROVIDERS, providerOf } from '../model/provider.ts';
import { modelFor } from '../model/reach.ts';
import { DEFAULT_COMPANY, readOptions } from './options.ts';
import { bold, dim, yellow } from './style.ts';

const EXAMPLES = 'examples';
const SITE = path.join('dist', 'site');
const PORT = 4321;

/** The example companies, each with the requests its folder suggests, and any company named with --company. */
async function offersFrom(extra: string | undefined): Promise<Offer[]> {
  const offers: Offer[] = [];
  for (const name of fs.existsSync(EXAMPLES) ? fs.readdirSync(EXAMPLES).sort() : []) {
    const file = path.join(EXAMPLES, name, 'company.ts');
    if (!fs.existsSync(file)) continue;
    const presets = path.join(EXAMPLES, name, 'requests.ts');
    const { requests = [] } = fs.existsSync(presets) ? ((await import(pathToFileURL(path.resolve(presets)).href)) as { requests?: { label: string; request: string }[] }) : {};
    offers.push({ id: name, company: await loadCompany(file), presets: requests.map(({ label, request }) => ({ label, request })) });
  }
  if (extra && !offers.some((offer) => path.resolve(EXAMPLES, offer.id, 'company.ts') === path.resolve(extra))) {
    const company = await loadCompany(extra);
    offers.unshift({ id: company.slug, company, presets: [] });
  }
  return offers;
}

/** Opens an address in the person's browser. If that fails they still have the address in the terminal. */
function openInBrowser(url: string): void {
  const [command, ...args] = process.platform === 'darwin' ? ['open', url] : process.platform === 'win32' ? ['cmd', '/c', 'start', '', url] : ['xdg-open', url];
  if (!command) return;
  spawn(command, args, { stdio: 'ignore', detached: true })
    .on('error', () => undefined)
    .unref();
}

/**
 * `cubby app`: the website on this computer, with a Start button. Runs made from it use the
 * keys in .env, are held to the same cost caps as a run from the command line, and are kept
 * in the workspace folder.
 */
export async function appCommand(args: string[]): Promise<number> {
  const options = readOptions(args);
  if (!fs.existsSync(path.join(SITE, 'index.html'))) {
    console.error(`\n  The website has not been built yet. Run ${bold('npm start')}, which builds it first.\n`);
    return 1;
  }
  if (fs.existsSync('.env')) process.loadEnvFile('.env');

  const runs = new LocalRuns({
    offers: await offersFrom(options.company === DEFAULT_COMPANY ? undefined : options.company),
    workspace: 'workspace',
    model: modelFor,
    images: (most) => {
      const maker = higgsfieldFromEnv();
      return maker && limitImages(maker, most);
    },
    pictureUsd: imageUsdFromEnv(),
    notReady: (model) => {
      const provider = providerOf(model);
      return keysFound()[provider] ? null : `There is no ${PROVIDERS[provider].name} API key yet. Add one first.`;
    },
  });

  const app = await startApp({ site: SITE, envFile: '.env', runs, checkKey, port: PORT }).catch(() => startApp({ site: SITE, envFile: '.env', runs, checkKey }));

  console.log(`\n  ${bold('cubby')} is open at ${bold(app.url)}`);
  console.log(`  ${dim('It answers this computer only. Press Ctrl+C here to close it.')}`);
  if (!keysFound().anthropic && !keysFound().openai) console.log(`  ${yellow('No API key yet.')} ${dim('The page will ask for one before the first run.')}`);
  console.log();
  if (!process.env['CUBBY_NO_BROWSER']) openInBrowser(app.url);

  await new Promise<void>((resolve) => process.once('SIGINT', resolve));
  await app.close();
  return 0;
}
