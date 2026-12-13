import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ApprovalGate } from '../src/approvals/gate.ts';
import type { Stamped } from '../src/events.ts';
import { findImageBriefs, placeImage } from '../src/images/briefs.ts';
import { higgsfieldFromEnv, higgsfieldImages } from '../src/images/higgsfield.ts';
import { limitImages } from '../src/images/limit.ts';
import type { ImageBrief, ImageMaker } from '../src/images/types.ts';
import { runJob } from '../src/job/run.ts';
import { readRequest } from '../src/request/read.ts';
import { fileStore } from '../src/store/files.ts';
import { memoryStore } from '../src/store/memory.ts';
import { workspaceFor } from '../src/workspace/paths.ts';
import { draftPrompt } from '../src/team/prompts.ts';
import { fakeModel, tinyCompany } from './helpers.ts';

const PIXELS = new Uint8Array([137, 80, 78, 71]);

/** A stand-in for the images add-on that records what it was asked to draw. */
function fakeImages(options: { billing?: 'real' | 'simulated'; usdEach?: number; fail?: boolean } = {}): ImageMaker & { asked: ImageBrief[] } {
  const asked: ImageBrief[] = [];
  return {
    billing: options.billing ?? 'simulated',
    model: 'stand-in',
    usdEach: options.usdEach ?? 0.1,
    asked,
    make(brief) {
      asked.push(brief);
      if (options.fail) return Promise.reject(new Error('The image service is down.'));
      return Promise.resolve({ bytes: PIXELS, extension: 'png' });
    },
  };
}

const request = 'Design makes a poster.';
const poster = (briefs: number) =>
  `# Poster\n\nA poster.\n\n## Images\n\n${Array.from({ length: briefs }, (_, i) => `- [image 16:9] A copper kettle, view ${i + 1}`).join('\n')}`;

async function run(options: { images?: ImageMaker; briefs?: number; perJobUsd?: number; billing?: 'real' | 'simulated' } = {}) {
  const company = tinyCompany(options.perJobUsd === undefined ? {} : { budget: { perJobUsd: options.perJobUsd } });
  const reading = readRequest(request, company);
  if (!reading.ok) throw new Error(reading.problem);
  const store = memoryStore();
  const events: Stamped[] = [];
  const model = fakeModel((call) => (call.who.phase === 'draft' ? poster(options.briefs ?? 1) : undefined), { billing: options.billing ?? 'simulated' });
  const job = { company, request, steps: reading.steps, model, store, onEvent: (e: Stamped) => events.push(e), ...(options.images ? { images: options.images } : {}) };
  return { job, store, events };
}

describe('image briefs', () => {
  it('finds each brief with its shape, and defaults the shape when none is given', () => {
    expect(findImageBriefs('Intro\n- [image 16:9] A kettle at dawn\n* [Image] A teapot\n- [spend $5] Not an image')).toEqual([
      { line: '- [image 16:9] A kettle at dawn', aspect: '16:9', prompt: 'A kettle at dawn' },
      { line: '* [Image] A teapot', aspect: '4:3', prompt: 'A teapot' },
    ]);
  });

  it('finds a brief whose marker was set in bold, and leaves the bold out of the description', () => {
    const line = '- **[image 16:9] Key image:** A letter tray on a kitchen table';
    expect(findImageBriefs(`## Images\n\n${line}\n`)).toEqual([{ line, aspect: '16:9', prompt: 'Key image: A letter tray on a kitchen table' }]);
  });

  it('puts the picture under its brief, as a link to a file beside the work', () => {
    expect(placeImage('- [image] A [copper] kettle\n\nMore.', '- [image] A [copper] kettle', 'A [copper] kettle', 'kettle 1.png')).toBe(
      '- [image] A [copper] kettle\n\n  ![A copper kettle](<./kettle 1.png>)\n\nMore.',
    );
  });

  it('tells only a team with an image maker how to write a brief', () => {
    const [research, design] = tinyCompany().teams;
    if (!research || !design) throw new Error('unreachable');
    const brief = { request, task: 'makes a poster' };
    expect(draftPrompt(design, brief, [])).toContain('[image 4:3]');
    expect(draftPrompt(research, brief, [])).not.toContain('[image');
  });
});

describe('images in a job', () => {
  it('keeps the brief as text and makes nothing when the add-on is off', async () => {
    const { job, store, events } = await run();
    const record = await runJob(job);
    expect(record.outcomes[0]?.images).toEqual([]);
    expect(store.assets.size).toBe(0);
    expect(events.find((e) => e.type === 'image-skipped')).toMatchObject({ brief: 'A copper kettle, view 1', reason: expect.stringContaining('add-on is off') });
    expect(store.work.get(record.outcomes[0]?.file ?? '')).toContain('- [image 16:9] A copper kettle, view 1');
  });

  it('makes the picture from the brief, saves it with the run, and links it from the work', async () => {
    const images = fakeImages();
    const { job, store, events } = await run({ images });
    const record = await runJob(job);

    expect(images.asked).toEqual([{ prompt: 'A copper kettle, view 1', aspect: '16:9' }]);
    const [file] = record.outcomes[0]?.images ?? [];
    expect(store.assets.get(file ?? '')).toEqual(PIXELS);
    expect(events.find((e) => e.type === 'image-made')).toMatchObject({ team: 'design', file, usd: 0.1 });

    const saved = store.work.get(record.outcomes[0]?.file ?? '') ?? '';
    const link = /!\[A copper kettle, view 1\]\(<\.\/([^>]+)>\)/.exec(saved);
    expect(file?.endsWith(link?.[1] ?? 'missing')).toBe(true);
    expect(saved).not.toContain('http');
  });

  it('counts each picture toward the job and puts it in the cost log under the image maker', async () => {
    const { job, store } = await run({ images: fakeImages({ usdEach: 0.04 }), perJobUsd: 1 });
    const record = await runJob(job);
    const entry = store.costs().find((c) => c.phase === 'image');
    expect(entry).toMatchObject({ team: 'design', member: 'Eli', usd: 0.04, model: 'stand-in' });
    expect(record.usd).toBeCloseTo(store.costs().reduce((sum, c) => sum + c.usd, 0), 10);
    expect(record.usd).toBeGreaterThan(0.04);
  });

  it('skips a picture that would pass the per-job cap, and finishes the job', async () => {
    const images = fakeImages({ usdEach: 0.3 });
    const { job, events } = await run({ images, perJobUsd: 0.25 });
    const record = await runJob(job);
    expect(images.asked).toEqual([]);
    expect(record.status).toBe('done');
    expect(record.usd).toBeLessThanOrEqual(0.25);
    expect(events.find((e) => e.type === 'image-skipped')).toMatchObject({ reason: expect.stringContaining('cost cap') });
  });

  it('skips a picture that would pass the monthly cap', async () => {
    const images = fakeImages({ usdEach: 0.1 });
    const { job, store } = await run({ images });
    store.appendCost({ at: new Date().toISOString(), job: 'earlier', team: 'design', member: 'Dee', phase: 'draft', model: 'm', inputTokens: 0, outputTokens: 0, usd: 4.95, billing: 'simulated' });
    await runJob(job);
    expect(images.asked).toEqual([]);
  });

  it('makes at most two pictures for one piece of work', async () => {
    const images = fakeImages({ usdEach: 0.01 });
    const { job, events } = await run({ images, briefs: 3 });
    const record = await runJob(job);
    expect(images.asked).toHaveLength(2);
    expect(record.outcomes[0]?.images).toHaveLength(2);
    expect(events.filter((e) => e.type === 'image-skipped')).toHaveLength(1);
  });

  it('keeps going when a picture fails, and charges nothing for it', async () => {
    const { job, store, events } = await run({ images: fakeImages({ fail: true }) });
    const record = await runJob(job);
    expect(record.status).toBe('done');
    expect(events.find((e) => e.type === 'image-skipped')).toMatchObject({ reason: 'The image service is down.' });
    expect(store.costs().some((c) => c.phase === 'image')).toBe(false);
  });

  it('makes no pictures for work a house rule has blocked', async () => {
    const images = fakeImages();
    const company = tinyCompany({ bannedWords: ['poster'] });
    const reading = readRequest(request, company);
    if (!reading.ok) throw new Error(reading.problem);
    const model = fakeModel((call) => (call.who.phase === 'draft' || call.who.phase === 'revise' ? poster(1) : undefined));
    const record = await runJob({ company, request, steps: reading.steps, model, store: memoryStore(), images });
    expect(record.status).toBe('blocked');
    expect(images.asked).toEqual([]);
  });

  it('refuses to make real images in a simulated run', async () => {
    const { job } = await run({ images: fakeImages({ billing: 'real' }) });
    await expect(runJob(job)).rejects.toThrow('simulated run cannot make real images');
  });

  it('makes real images only inside a run a person approved', async () => {
    const images = fakeImages({ billing: 'real' });
    const { job, store } = await run({ images, billing: 'real' });
    await expect(runJob({ ...job, id: 'job-1' })).rejects.toThrow('not been approved');
    expect(images.asked).toEqual([]);

    const gate = new ApprovalGate(store);
    const approval = gate.ask({ kind: 'run', job: 'job-1', what: request });
    gate.decide(approval.id, 'approved', 'test');
    await runJob({ ...job, id: 'job-1', runApproval: approval.id });
    expect(images.asked).toHaveLength(1);
  });

  it('writes the picture as a file beside the work when output is kept as files', async () => {
    const workspace = workspaceFor(tinyCompany(), 'simulated', fs.mkdtempSync(path.join(os.tmpdir(), 'cubby-images-')));
    const { job } = await run({ images: fakeImages() });
    const record = await runJob({ ...job, store: fileStore(workspace) });
    const [file] = record.outcomes[0]?.images ?? [];
    expect(path.dirname(file ?? '')).toBe(path.dirname(record.outcomes[0]?.file ?? ''));
    expect(new Uint8Array(fs.readFileSync(file ?? ''))).toEqual(PIXELS);
  });
});

describe('a limit on how many images are made', () => {
  it('stops at the limit across jobs, counts what it made, and lets the job finish without the rest', async () => {
    const inner = fakeImages({ usdEach: 0.01 });
    const limited = limitImages(inner, 3);

    const first = await run({ images: limited, briefs: 2 });
    await runJob(first.job);
    const second = await run({ images: limited, briefs: 2 });
    const record = await runJob(second.job);

    expect(inner.asked).toHaveLength(3);
    expect(limited.made()).toBe(3);
    expect(record.status).toBe('done');
    expect(second.events.find((e) => e.type === 'image-skipped')).toMatchObject({ reason: expect.stringContaining('limit of 3 images') });
  });

  it('counts an image that failed, since it may still have been charged', async () => {
    const limited = limitImages(fakeImages({ fail: true }), 1);
    await limited.make({ prompt: 'x', aspect: '4:3' }).catch(() => undefined);
    expect(limited.made()).toBe(1);
    await expect(limited.make({ prompt: 'x', aspect: '4:3' })).rejects.toThrow('used up');
  });
});

describe('the Higgsfield add-on', () => {
  /** A stand-in for the network: answers each address from a list and records what was sent. */
  function fakeFetch(statuses: unknown[]) {
    const sent: { url: string; init: RequestInit | undefined }[] = [];
    const send = ((input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      sent.push({ url, init });
      if (url.endsWith('/marketing-studio/image')) return Promise.resolve(Response.json({ request_id: 'r1' }));
      if (url.endsWith('/requests/r1/status')) return Promise.resolve(Response.json(statuses.shift() ?? { status: 'failed' }));
      if (url === 'https://files.example/out.webp') return Promise.resolve(new Response(PIXELS, { headers: { 'content-type': 'image/webp' } }));
      return Promise.resolve(new Response('no', { status: 404 }));
    }) as typeof fetch;
    return { send, sent };
  }
  const done = { status: 'completed', images: [{ url: 'https://files.example/out.webp' }] };
  const maker = (send: typeof fetch) => higgsfieldImages({ credentials: 'id:secret', fetch: send, pollMs: 0 });

  it('is off without a key, and says so when the key is the wrong shape', () => {
    expect(higgsfieldFromEnv({})).toBeUndefined();
    expect(higgsfieldFromEnv({ HF_CREDENTIALS: '  ' })).toBeUndefined();
    expect(() => higgsfieldFromEnv({ HF_CREDENTIALS: 'just-one-part' })).toThrow('key-id:key-secret');
    expect(higgsfieldFromEnv({ HF_CREDENTIALS: 'id:secret' })).toMatchObject({ billing: 'real', usdEach: 0.1 });
    expect(higgsfieldFromEnv({ HF_CREDENTIALS: 'id:secret', CUBBY_IMAGE_USD: '0.25' })?.usdEach).toBe(0.25);
  });

  it('submits the brief at medium quality and 1k, polls until done, and downloads the picture', async () => {
    const { send, sent } = fakeFetch([{ status: 'queued' }, { status: 'in_progress' }, done]);
    const image = await maker(send).make({ prompt: 'A copper kettle', aspect: '16:9' });

    expect(image).toEqual({ bytes: PIXELS, extension: 'webp' });
    expect(sent.map((s) => s.url)).toEqual([
      'https://api.higgsfield.ai/marketing-studio/image',
      'https://api.higgsfield.ai/requests/r1/status',
      'https://api.higgsfield.ai/requests/r1/status',
      'https://api.higgsfield.ai/requests/r1/status',
      'https://files.example/out.webp',
    ]);
    expect(sent[0]?.init?.method).toBe('POST');
    expect(JSON.parse(String(sent[0]?.init?.body))).toEqual({ prompt: 'A copper kettle', quality: 'medium', resolution: '1k', aspect_ratio: '16:9' });
  });

  it('sends the key to the API and never to the host the picture is downloaded from', async () => {
    const { send, sent } = fakeFetch([done]);
    await maker(send).make({ prompt: 'A kettle', aspect: '4:3' });
    const authorization = (init: RequestInit | undefined) => (init?.headers as Record<string, string> | undefined)?.['Authorization'];
    expect(authorization(sent[0]?.init)).toBe('Key id:secret');
    expect(authorization(sent[1]?.init)).toBe('Key id:secret');
    expect(sent[2]?.init).toBeUndefined();
  });

  it('reports a failed request, a refused brief, and a refused key, without the key in the message', async () => {
    await expect(maker(fakeFetch([{ status: 'failed' }]).send).make({ prompt: 'x', aspect: '4:3' })).rejects.toThrow('could not make the image');
    await expect(maker(fakeFetch([{ status: 'nsfw' }]).send).make({ prompt: 'x', aspect: '4:3' })).rejects.toThrow('unsafe');

    const refused = (() => Promise.resolve(new Response('no', { status: 401, statusText: 'Unauthorized' }))) as typeof fetch;
    const error = await maker(refused).make({ prompt: 'x', aspect: '4:3' }).catch((e: unknown) => e);
    expect(String(error)).toContain('Higgsfield did not accept the key in HF_CREDENTIALS');
    expect(String(error)).not.toContain('secret');
  });

  it('gives up when the request never finishes', async () => {
    const forever = Array.from({ length: 50 }, () => ({ status: 'queued' }));
    const slow = higgsfieldImages({ credentials: 'id:secret', fetch: fakeFetch(forever).send, pollMs: 1, timeoutMs: 5 });
    await expect(slow.make({ prompt: 'x', aspect: '4:3' })).rejects.toThrow('did not finish');
  });
});
