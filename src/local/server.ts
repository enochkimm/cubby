import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { refusal } from './guard.ts';
import { isKeyName, keysFound, problemWith, saveKey } from './keys.ts';
import type { KeyName } from './keys.ts';
import { Refused } from './runs.ts';
import type { LocalRuns } from './runs.ts';

export interface AppOptions {
  /** The folder holding the built website. */
  site: string;
  /** The file keys are saved in. */
  envFile: string;
  runs: LocalRuns;
  /** The port to listen on. Nought asks the system for any free one. */
  port?: number;
  /**
   * Asks the key's own service whether it accepts the key, before the key is saved. A key
   * that is refused is not saved. One that could not be checked, because the service could
   * not be reached, is saved and the page is told it was not checked.
   */
  checkKey?: (name: KeyName, value: string) => Promise<KeyCheck>;
}

/** What a key's own service said about it. */
export type KeyCheck = { verdict: 'accepted' | 'unchecked' } | { verdict: 'refused'; why: string };

export interface RunningApp {
  url: string;
  port: number;
  /** The code the page must send with its requests. Tests use it; nothing prints it. */
  token: string;
  close(): Promise<void>;
}

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ico': 'image/x-icon',
};

/** The most a request may send. A request and a key are both short. */
const MOST_BYTES = 20_000;

/**
 * The local app: the website, served from this computer, with a small API beside it that
 * can save a key, start a run and show the runs that have been kept.
 *
 * It listens on this computer only, and `guard.ts` decides which requests it answers.
 * Nothing it sends ever contains a key.
 */
export function startApp(options: AppOptions): Promise<RunningApp> {
  const { runs } = options;
  const token = randomBytes(32).toString('hex');
  let port = options.port ?? 0;

  const server = http.createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://local');
    const method = request.method ?? 'GET';
    const send = (status: number, body: unknown) => {
      response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
      response.end(JSON.stringify(body));
    };

    const refused = refusal({ method, path: url.pathname, headers: request.headers }, { port, token });
    if (refused) return send(403, { problem: refused });

    const session = () => ({
      token,
      keys: keysFound(),
      running: runs.running(),
      // What the page needs to show a cost before a run: this month's spending, and a picture's price.
      companies: runs.offers().map((offer) => ({ id: offer.id, company: offer.company, presets: offer.presets, monthUsd: runs.spentThisMonth(offer.id) })),
      pictureUsd: runs.pictureUsd(),
    });

    if (!url.pathname.startsWith('/api/')) return method === 'GET' ? serveFile(options.site, url.pathname, response) : send(405, { problem: 'Not allowed.' });

    const [, , area, id, part, name] = url.pathname.split('/').map(decodeURIComponent);
    const route = `${method} ${area ?? ''}${id ? '/:id' : ''}${part ? `/${part}` : ''}`;

    if (route === 'GET session') return send(200, session());

    if (route === 'POST keys') {
      return void readJson(request)
        .then(async (body) => {
          const { name: key, value } = body as { name?: unknown; value?: unknown };
          if (!isKeyName(key) || typeof value !== 'string') return send(400, { problem: 'Say which key, and what it is.' });
          const problem = problemWith(key, value.trim());
          if (problem) return send(400, { problem });
          // A key of the right shape can still be one its service turns away. Finding that
          // out now costs nothing, and saves a run that fails on its first call.
          const check = (await options.checkKey?.(key, value.trim()).catch((): KeyCheck => ({ verdict: 'unchecked' }))) ?? { verdict: 'unchecked' };
          if (check.verdict === 'refused') return send(400, { problem: check.why });
          saveKey(options.envFile, key, value.trim());
          // The answer says which keys are there now. It never says what any of them is.
          send(200, { keys: keysFound(), checked: check.verdict === 'accepted' });
        })
        .catch(() => send(400, { problem: 'That could not be read.' }));
    }

    if (route === 'GET runs') return send(200, runs.list());

    if (route === 'POST runs') {
      return void readJson(request)
        .then((body) => {
          const { company, request: text, pictures, limitUsd, model } = body as { company?: unknown; request?: unknown; pictures?: unknown; limitUsd?: unknown; model?: unknown };
          if (typeof company !== 'string' || typeof text !== 'string') return send(400, { problem: 'Say which company, and what to ask it.' });
          // Each choice is passed on only when it is the kind of thing it should be. The run checks its range.
          const choices = {
            ...(typeof pictures === 'number' ? { pictures } : {}),
            ...(typeof limitUsd === 'number' ? { limitUsd } : {}),
            ...(typeof model === 'string' ? { model } : {}),
          };
          send(201, { id: runs.start(company, text, choices) });
        })
        .catch((error: unknown) => (error instanceof Refused ? send(error.status, { problem: error.message }) : send(400, { problem: 'That could not be read.' })));
    }

    if (route === 'GET runs/:id' && id) {
      const recording = runs.read(id);
      return recording ? send(200, recording) : send(404, { problem: 'There is no such run.' });
    }

    if (route === 'GET runs/:id/events' && id) {
      // One line of JSON for each thing that happens, for as long as the run goes on.
      response.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
      const stop = runs.follow(id, (item) => (item ? response.write(`${JSON.stringify(item)}\n`) : response.end()));
      if (!stop) return void response.end();
      request.on('close', stop);
      return;
    }

    if (route === 'GET runs/:id/pictures' && id && name) {
      const picture = runs.picture(id, name);
      if (!picture) return send(404, { problem: 'There is no such picture.' });
      // Not to be loaded into another site's page.
      response.writeHead(200, { 'content-type': TYPES[path.extname(name).toLowerCase()] ?? 'application/octet-stream', 'cross-origin-resource-policy': 'same-origin', 'cache-control': 'private, max-age=3600' });
      return void response.end(picture);
    }

    send(404, { problem: 'There is nothing here.' });
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    // This computer only: not the network it is on.
    server.listen(port, '127.0.0.1', () => {
      port = (server.address() as AddressInfo).port;
      resolve({
        url: `http://127.0.0.1:${port}/`,
        port,
        token,
        close: () =>
          new Promise((done) => {
            server.closeAllConnections();
            server.close(() => done());
          }),
      });
    });
  });
}

/** Sends a file of the built website, and nothing from outside its folder. */
function serveFile(site: string, pathname: string, response: http.ServerResponse): void {
  const root = path.resolve(site);
  const wanted = path.resolve(root, `.${decodeURIComponent(pathname)}`);
  const file = wanted === root || !wanted.startsWith(root + path.sep) ? path.join(root, 'index.html') : wanted.endsWith(path.sep) ? path.join(wanted, 'index.html') : wanted;
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    return void response.end('Not found.');
  }
  response.writeHead(200, { 'content-type': TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
  if (path.basename(file) === 'index.html') return void response.end(markedLocal(fs.readFileSync(file, 'utf8')));
  fs.createReadStream(file).pipe(response);
}

/** The tag that tells the page it is being served by the local app. */
export const LOCAL_MARK = '<meta name="cubby-app" content="local" />';

/**
 * The page with that tag in its head. The same built page is the public site, where the tag
 * is absent, so the public page knows not to look for an API and asks for nothing.
 */
function markedLocal(page: string): string {
  return page.includes('<head>') ? page.replace('<head>', `<head>${LOCAL_MARK}`) : `${LOCAL_MARK}${page}`;
}

function readJson(request: http.IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    request.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MOST_BYTES) {
        reject(new Error('too large'));
        request.destroy();
      } else chunks.push(chunk);
    });
    request.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (error) {
        reject(error instanceof Error ? error : new Error('not JSON'));
      }
    });
    request.on('error', reject);
  });
}
