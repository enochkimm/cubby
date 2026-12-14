import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import OpenAI from 'openai';
import { afterEach, describe, expect, it } from 'vitest';
import { checkKey } from '../src/local/check-key.ts';
import { refusal } from '../src/local/guard.ts';
import { KEYS, keysFound, problemWith, saveKey, withVariable } from '../src/local/keys.ts';
import { LocalRuns, Refused } from '../src/local/runs.ts';
import type { Followed } from '../src/local/runs.ts';
import { startApp } from '../src/local/server.ts';
import type { AppOptions, RunningApp } from '../src/local/server.ts';
import type { Recording, RunSummary } from '../src/recording.ts';
import { fakeModel, tinyCompany } from './helpers.ts';

const A_KEY = `sk-ant-${'a'.repeat(40)}`;
const AN_OPENAI_KEY = `sk-proj-${'b'.repeat(40)}`;

const folders: string[] = [];
function tempFolder(): string {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'cubby-local-'));
  folders.push(folder);
  return folder;
}

describe('keeping a key', () => {
  it('sets a variable in the file, replacing its line if it has one and leaving the others alone', () => {
    expect(withVariable('', 'A', '1')).toBe('A=1\n');
    expect(withVariable('# note\nA=old\nB=2\n', 'A', 'new')).toBe('# note\nA=new\nB=2\n');
    expect(withVariable('B=2', 'A', '1')).toBe('B=2\nA=1\n');
  });

  it('turns away anything that is not one run of key characters', () => {
    expect(problemWith('anthropic', A_KEY)).toBeNull();
    expect(problemWith('anthropic', 'short')).toContain('too short');
    expect(problemWith('anthropic', `${A_KEY}\nHF_CREDENTIALS=x`)).toContain('no spaces');
    expect(problemWith('anthropic', `sk-other-${'a'.repeat(40)}`)).toContain('sk-ant-');
    expect(problemWith('openai', AN_OPENAI_KEY)).toBeNull();
    expect(problemWith('openai', `key-${'a'.repeat(40)}`)).toContain('starts with "sk-"');
    // One maker's key pasted into the other's box is caught before anything is sent anywhere.
    expect(problemWith('openai', A_KEY)).toContain('That is an Anthropic API key');
    expect(problemWith('higgsfield', 'a'.repeat(30))).toContain('colon');
    expect(problemWith('higgsfield', `${'a'.repeat(20)}:${'b'.repeat(20)}`)).toBeNull();
  });

  it('writes it to a file only its owner can read, and hands it to the running process', () => {
    const file = path.join(tempFolder(), '.env');
    const env: Record<string, string | undefined> = {};
    saveKey(file, 'anthropic', A_KEY, env);
    expect(fs.readFileSync(file, 'utf8')).toBe(`${KEYS.anthropic}=${A_KEY}\n`);
    expect(fs.statSync(file).mode & 0o777).toBe(0o600);
    expect(keysFound(env)).toEqual({ anthropic: true, openai: false, higgsfield: false });
  });

  it("keeps each maker's key under its own name", () => {
    const file = path.join(tempFolder(), '.env');
    const env: Record<string, string | undefined> = {};
    saveKey(file, 'anthropic', A_KEY, env);
    saveKey(file, 'openai', AN_OPENAI_KEY, env);
    expect(fs.readFileSync(file, 'utf8')).toBe(`ANTHROPIC_API_KEY=${A_KEY}\nOPENAI_API_KEY=${AN_OPENAI_KEY}\n`);
    expect(keysFound(env)).toEqual({ anthropic: true, openai: true, higgsfield: false });
  });
});

describe("asking a key's own service about it", () => {
  // Stand-ins for the free call that lists a model. Nothing here reaches either service.
  const never = () => Promise.reject(new Error('This maker should not have been asked.'));
  const asking = (openai: (key: string) => Promise<unknown>) => ({ anthropic: never, openai });
  const refused = (status: number, body: { type: string; code?: string; message: string }) => OpenAI.APIError.generate(status, { error: body }, undefined, new Headers());

  it('accepts a key the service answers', async () => {
    const seen: string[] = [];
    expect(await checkKey('openai', AN_OPENAI_KEY, asking((key) => Promise.resolve(seen.push(key))))).toEqual({ verdict: 'accepted' });
    expect(seen).toEqual([AN_OPENAI_KEY]);
  });

  it('refuses a key the service says no to, and names the service', async () => {
    const no = refused(401, { type: 'invalid_request_error', code: 'invalid_api_key', message: 'Incorrect API key provided.' });
    const check = await checkKey('openai', AN_OPENAI_KEY, asking(() => Promise.reject(no)));
    expect(check).toMatchObject({ verdict: 'refused', why: expect.stringContaining('OpenAI did not accept that key') as string });
    // The reason is for the page to show, so it must not carry the key.
    expect(JSON.stringify(check)).not.toContain(AN_OPENAI_KEY);
  });

  it('leaves a key unchecked when the service could not be reached or was busy', async () => {
    expect(await checkKey('openai', AN_OPENAI_KEY, asking(() => Promise.reject(new Error('fetch failed'))))).toEqual({ verdict: 'unchecked' });
    const busy = refused(503, { type: 'server_error', message: 'The server is overloaded.' });
    expect(await checkKey('openai', AN_OPENAI_KEY, asking(() => Promise.reject(busy)))).toEqual({ verdict: 'unchecked' });
  });

  it('asks nobody about a Higgsfield key', async () => {
    expect(await checkKey('higgsfield', `${'a'.repeat(20)}:${'b'.repeat(20)}`, { anthropic: never, openai: never })).toEqual({ verdict: 'unchecked' });
  });
});

describe('which requests the local app answers', () => {
  const expect_ = { port: 4321, token: 'the-code' };
  const own = { host: '127.0.0.1:4321' };
  const asked = (method: string, at: string, headers: Record<string, string>) => refusal({ method, path: at, headers }, expect_);

  it('answers its own page, for files and for the session', () => {
    expect(asked('GET', '/', own)).toBeNull();
    expect(asked('GET', '/api/session', { host: 'localhost:4321', 'sec-fetch-site': 'same-origin' })).toBeNull();
  });

  it('refuses a request addressed to it by another name, which is how a hostile page would reach it', () => {
    expect(asked('GET', '/api/session', { host: 'evil.example:4321' })).toContain('addressed to it on this computer');
    expect(asked('GET', '/', { host: '127.0.0.1:9999' })).not.toBeNull();
  });

  it('refuses a request sent by another site, even one that knows the code', () => {
    const json = { ...own, 'x-cubby-token': 'the-code', 'content-type': 'application/json' };
    expect(asked('POST', '/api/runs', { ...json, origin: 'https://evil.example' })).toContain('its own page');
    expect(asked('POST', '/api/runs', { ...json, 'sec-fetch-site': 'cross-site' })).toContain('its own page');
    expect(asked('POST', '/api/runs', { ...json, origin: 'http://127.0.0.1:4321' })).toBeNull();
  });

  it('refuses anything that can spend money or touch a key unless it carries the code', () => {
    expect(asked('POST', '/api/runs', { ...own, 'content-type': 'application/json' })).toContain('code');
    expect(asked('POST', '/api/keys', { ...own, 'content-type': 'application/json', 'x-cubby-token': 'a-guess' })).toContain('code');
    expect(asked('GET', '/api/runs', own)).toContain('code');
  });

  it('refuses a form post, which a page on another site could send without asking the browser first', () => {
    expect(asked('POST', '/api/runs', { ...own, 'x-cubby-token': 'the-code', 'content-type': 'text/plain' })).toContain('JSON');
  });

  it('shows a picture without the code, since a picture on a page cannot send one', () => {
    expect(asked('GET', '/api/runs/a-run/pictures/one.png', own)).toBeNull();
  });
});

/** The local app with a stand-in model, a company made for tests, and folders of its own. */
async function open(options: { notReady?: (model: string) => string | null; checkKey?: AppOptions['checkKey']; reached?: string[] } = {}) {
  const root = tempFolder();
  const site = path.join(root, 'site');
  fs.mkdirSync(site);
  fs.writeFileSync(path.join(site, 'index.html'), '<!doctype html><head><title>cubby</title></head>');
  const model = fakeModel();
  const { checkKey, reached, ...forRuns } = options;
  // `reached` collects the model each run asked to be put through to.
  const reach = (id: string) => {
    reached?.push(id);
    return model;
  };
  const runs = new LocalRuns({ offers: [{ id: 'tiny', company: tinyCompany(), presets: [{ label: 'Kettles', request: 'Research looks into kettles.' }] }], workspace: path.join(root, 'workspace'), model: reach, ...forRuns });
  const app = await startApp({ site, envFile: path.join(root, '.env'), runs, ...(checkKey ? { checkKey } : {}) });
  apps.push(app);
  return { app, runs, root, model };
}

const apps: RunningApp[] = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()));
  for (const folder of folders.splice(0)) fs.rmSync(folder, { recursive: true, force: true });
  // A key saved through the app is also given to this process, so it is taken away again.
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.OPENAI_API_KEY;
});

/** A request with exactly the headers given, which `fetch` would not allow for Host. */
function ask(app: RunningApp, method: string, at: string, options: { headers?: Record<string, string>; body?: unknown; token?: boolean } = {}): Promise<{ status: number; text: string; json: unknown }> {
  const body = options.body === undefined ? undefined : JSON.stringify(options.body);
  const headers = {
    host: `127.0.0.1:${app.port}`,
    ...(options.token === false ? {} : { 'x-cubby-token': app.token }),
    ...(body ? { 'content-type': 'application/json' } : {}),
    ...options.headers,
  };
  return new Promise((resolve, reject) => {
    const request = http.request({ host: '127.0.0.1', port: app.port, method, path: at, headers }, (response) => {
      let text = '';
      response.setEncoding('utf8');
      response.on('data', (chunk: string) => (text += chunk));
      response.on('end', () => {
        let json: unknown = null;
        try {
          json = JSON.parse(text);
        } catch {
          // Not every answer is JSON: a run is told as lines, and the page is HTML.
        }
        resolve({ status: response.statusCode ?? 0, text, json });
      });
    });
    request.on('error', reject);
    request.end(body);
  });
}

describe('the local app', () => {
  it('serves the website, and nothing from outside its folder', async () => {
    const { app, root } = await open();
    fs.writeFileSync(path.join(root, '.env'), `${KEYS.anthropic}=${A_KEY}\n`);
    expect((await ask(app, 'GET', '/')).text).toContain('<title>cubby</title>');
    // The page is marked as the local app's, which is how it knows there is an API to ask.
    expect((await ask(app, 'GET', '/')).text).toContain('<meta name="cubby-app" content="local" />');
    for (const way of ['/../.env', '/%2e%2e/.env', '/..%2f.env', '/%2e%2e%2f.env']) {
      expect((await ask(app, 'GET', way)).text, way).not.toContain(A_KEY);
    }
    expect((await ask(app, 'GET', '/missing.js')).status).toBe(404);
  });

  it('opens a session that names the companies and says which keys are there, without the keys', async () => {
    const { app } = await open();
    const { json } = await ask(app, 'GET', '/api/session', { token: false });
    expect(json).toMatchObject({ token: app.token, keys: { anthropic: false, openai: false, higgsfield: false }, running: null, companies: [{ id: 'tiny', presets: [{ label: 'Kettles' }] }] });
  });

  it('saves a key to .env and never sends it back', async () => {
    const { app, root } = await open();
    const saved = await ask(app, 'POST', '/api/keys', { body: { name: 'anthropic', value: ` ${A_KEY} ` } });
    // No check was set up here, so the answer says the key was saved without one.
    expect(saved.json).toEqual({ keys: { anthropic: true, openai: false, higgsfield: false }, checked: false });
    expect(fs.readFileSync(path.join(root, '.env'), 'utf8')).toBe(`${KEYS.anthropic}=${A_KEY}\n`);

    const session = await ask(app, 'GET', '/api/session');
    expect(saved.text + session.text).not.toContain(A_KEY);
  });

  it('asks the key\'s own service before saving, and does not save a key it refuses', async () => {
    const asked: string[] = [];
    const { app, root } = await open({
      checkKey: (name, value) => {
        asked.push(name);
        return Promise.resolve(value.endsWith('bad') ? { verdict: 'refused', why: 'Anthropic did not accept that key.' } : { verdict: 'accepted' });
      },
    });
    const refused = await ask(app, 'POST', '/api/keys', { body: { name: 'anthropic', value: `${A_KEY}bad` } });
    expect(refused.status).toBe(400);
    expect(refused.json).toEqual({ problem: 'Anthropic did not accept that key.' });
    expect(fs.existsSync(path.join(root, '.env'))).toBe(false);

    const accepted = await ask(app, 'POST', '/api/keys', { body: { name: 'anthropic', value: A_KEY } });
    expect(accepted.json).toEqual({ keys: { anthropic: true, openai: false, higgsfield: false }, checked: true });
    // Something that is not shaped like a key is turned away before anyone is asked about it.
    await ask(app, 'POST', '/api/keys', { body: { name: 'anthropic', value: 'short' } });
    expect(asked).toEqual(['anthropic', 'anthropic']);
  });

  it('saves a key it could not check, and says it was not checked', async () => {
    const { app, root } = await open({ checkKey: () => Promise.reject(new Error('no network')) });
    const saved = await ask(app, 'POST', '/api/keys', { body: { name: 'anthropic', value: A_KEY } });
    expect(saved.json).toEqual({ keys: { anthropic: true, openai: false, higgsfield: false }, checked: false });
    expect(fs.readFileSync(path.join(root, '.env'), 'utf8')).toContain(A_KEY);
  });

  it('will not save something that is not a key, or a key from a request without the code', async () => {
    const { app, root } = await open();
    expect((await ask(app, 'POST', '/api/keys', { body: { name: 'anthropic', value: 'x\nEVIL=1' } })).status).toBe(400);
    expect((await ask(app, 'POST', '/api/keys', { body: { name: 'anthropic', value: A_KEY }, token: false })).status).toBe(403);
    expect((await ask(app, 'POST', '/api/keys', { body: { name: 'anthropic', value: A_KEY }, headers: { origin: 'https://evil.example' } })).status).toBe(403);
    expect(fs.existsSync(path.join(root, '.env'))).toBe(false);
  });

  it('runs a request, tells it as it happens, and keeps it to be read again', async () => {
    const { app } = await open();
    const started = await ask(app, 'POST', '/api/runs', { body: { company: 'tiny', request: 'Research looks into kettles.' } });
    expect(started.status).toBe(201);
    const { id } = started.json as { id: string };

    // Following holds the connection open until the run is over.
    const told = (await ask(app, 'GET', `/api/runs/${id}/events`)).text.trim().split('\n').map((line) => JSON.parse(line) as Followed);
    expect(told[0]?.event.type).toBe('job-started');
    expect(told.at(-1)?.event).toMatchObject({ type: 'job-finished', status: 'done' });
    expect(told.find((item) => item.saved)?.saved).toMatchObject({ team: 'research', markdown: expect.stringContaining('Draft by Ada') as string });

    const list = (await ask(app, 'GET', '/api/runs')).json as RunSummary[];
    expect(list).toMatchObject([{ id, company: 'tiny', local: true, status: 'done', pictures: 0, request: 'Research looks into kettles.' }]);

    const recording = (await ask(app, 'GET', `/api/runs/${id}`)).json as Recording;
    expect(recording.events.length).toBe(told.length);
    expect(recording.work[0]?.markdown).toContain('Draft by Ada');
    expect(recording.approvals).toMatchObject([{ kind: 'run', status: 'approved', decidedBy: 'the local app (Start button)' }]);
  });

  it('says why when a request cannot be started', async () => {
    const { app } = await open({ notReady: () => 'There is no Anthropic API key yet. Add one first.' });
    const run = (body: unknown) => ask(app, 'POST', '/api/runs', { body });
    expect((await run({ company: 'tiny', request: 'Research looks into kettles.' })).json).toEqual({ problem: 'There is no Anthropic API key yet. Add one first.' });
    expect((await run({ company: 'nobody', request: 'Research looks into kettles.' })).status).toBe(400);
    expect((await run({ company: 'tiny', request: '   ' })).json).toMatchObject({ problem: expect.stringContaining('Type what you want') as string });
  });

  it('runs with the limit and the model the person chose, and keeps them with the run', async () => {
    const { app, runs } = await open();
    const id = runs.start('tiny', 'Research looks into kettles.', { limitUsd: 1.5, model: 'claude-sonnet-5-5' });
    // A page opened while it is going is told the same, so it shows the right limit.
    expect(runs.running()).toEqual({ id, company: 'tiny', request: 'Research looks into kettles.', model: 'claude-sonnet-5-5', limitUsd: 1.5 });

    await ask(app, 'GET', `/api/runs/${id}/events`);
    const recording = (await ask(app, 'GET', `/api/runs/${id}`)).json as Recording;
    expect(recording.company.model).toBe('claude-sonnet-5-5');
    expect(recording.company.budget).toEqual({ perJobUsd: 1.5, perMonthUsd: 5 });
    expect(recording.approvals).toMatchObject([{ kind: 'run', usd: 1.5 }]);
  });

  it("reaches the maker of the model that was chosen, and needs that maker's key and no other", async () => {
    const reached: string[] = [];
    // An app holding an Anthropic key only.
    const { app, runs } = await open({ reached, notReady: (model) => (model.startsWith('gpt-') ? 'There is no OpenAI API key yet. Add one first.' : null) });
    const run = async (model: string) => (await ask(app, 'POST', '/api/runs', { body: { company: 'tiny', request: 'Research looks into kettles.', model } })).json as { id?: string; problem?: string };

    expect((await run('gpt-6-luna')).problem).toBe('There is no OpenAI API key yet. Add one first.');
    expect(reached).toEqual([]);
    expect(runs.running()).toBeNull();

    const { id } = await run('claude-sonnet-5-5');
    expect(reached).toEqual(['claude-sonnet-5-5']);
    await ask(app, 'GET', `/api/runs/${id}/events`);
  });

  it("saves an OpenAI key through the page's API, beside the Anthropic one", async () => {
    const { app, root } = await open();
    await ask(app, 'POST', '/api/keys', { body: { name: 'anthropic', value: A_KEY } });
    const saved = await ask(app, 'POST', '/api/keys', { body: { name: 'openai', value: AN_OPENAI_KEY } });
    expect(saved.json).toEqual({ keys: { anthropic: true, openai: true, higgsfield: false }, checked: false });
    expect(saved.text).not.toContain(AN_OPENAI_KEY);
    expect(fs.readFileSync(path.join(root, '.env'), 'utf8')).toBe(`ANTHROPIC_API_KEY=${A_KEY}\nOPENAI_API_KEY=${AN_OPENAI_KEY}\n`);
    expect((await ask(app, 'GET', '/api/session')).text).not.toContain(AN_OPENAI_KEY);
  });

  it("runs one of OpenAI's models when it is chosen, and keeps its name with the run", async () => {
    const reached: string[] = [];
    const { app, runs } = await open({ reached });
    const id = runs.start('tiny', 'Research looks into kettles.', { model: 'gpt-6.2-sol' });
    await ask(app, 'GET', `/api/runs/${id}/events`);
    expect(reached).toEqual(['gpt-6.2-sol']);
    const recording = (await ask(app, 'GET', `/api/runs/${id}`)).json as Recording;
    expect(recording.company.model).toBe('gpt-6.2-sol');
    expect(recording.summary.source).toMatchObject({ kind: 'model', model: 'gpt-6.2-sol' });
  });

  it('refuses a limit, a model or a picture count it could not hold a run to', async () => {
    const { app } = await open();
    const run = async (choices: object) => (await ask(app, 'POST', '/api/runs', { body: { company: 'tiny', request: 'Research looks into kettles.', ...choices } })).json as { problem?: string };
    expect((await run({ limitUsd: 0.01 })).problem).toContain('between $0.05 and $5.00');
    expect((await run({ limitUsd: 50 })).problem).toContain('between $0.05 and $5.00');
    expect((await run({ model: 'a-model-with-no-price' })).problem).toContain('not a model cubby can price');
    expect((await run({ pictures: 9 })).problem).toContain('from 0 to 4');
    // No images add-on was set up for this app, which is what having no Higgsfield key means.
    expect((await run({ pictures: 1 })).problem).toContain('Pictures need a Higgsfield key');
  });

  it('tells the page what a picture costs and what each company has spent this month', async () => {
    const { app } = await open();
    const before = (await ask(app, 'GET', '/api/session')).json as { pictureUsd: number; companies: { monthUsd: number }[] };
    expect(before.pictureUsd).toBe(0.1);
    expect(before.companies[0]?.monthUsd).toBe(0);
  });

  it('runs one request at a time', async () => {
    const { runs } = await open();
    runs.start('tiny', 'Research looks into kettles.');
    expect(() => runs.start('tiny', 'Research looks into teapots.')).toThrow(Refused);
  });

  it('gives nothing for a run or a picture it does not have, however the name is written', async () => {
    const { app } = await open();
    expect((await ask(app, 'GET', '/api/runs/no-such-run')).status).toBe(404);
    expect((await ask(app, 'GET', '/api/runs/..%2F..%2F.env')).status).toBe(404);
    expect((await ask(app, 'GET', '/api/runs/a-run/pictures/..%2F..%2Fsecret.png')).status).toBe(404);
  });
});
