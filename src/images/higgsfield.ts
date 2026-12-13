import type { ImageBrief, ImageMaker, MadeImage } from './types.ts';

const BASE = 'https://api.higgsfield.ai';
const MODEL = 'marketing-studio/image';

export interface HiggsfieldOptions {
  /** "key-id:key-secret", from the HF_CREDENTIALS environment variable. */
  credentials: string;
  quality?: 'low' | 'medium' | 'high';
  resolution?: '1k' | '2k' | '4k';
  /**
   * The expected cost of one image at the chosen quality and size, in US dollars. The model
   * is priced by both, and the API does not report what a request cost, so this is an
   * estimate to check against the model's pricing page. The default is for medium at 1k.
   */
  usdEach?: number;
  fetch?: typeof fetch;
  /** Milliseconds between status checks. */
  pollMs?: number;
  timeoutMs?: number;
}

/** What one image is taken to cost when nobody has said. The API does not report a price. */
const ASSUMED_IMAGE_USD = 0.1;

/** What one image is expected to cost: CUBBY_IMAGE_USD when it is set to a price, otherwise the assumed one. */
export function imageUsdFromEnv(env: Record<string, string | undefined> = process.env): number {
  const set = Number(env['CUBBY_IMAGE_USD']);
  return set > 0 ? set : ASSUMED_IMAGE_USD;
}

/**
 * Why Higgsfield turned a request down, in words that say what to do. A key it does not
 * accept and a request it is limiting are the two a person can fix; anything else is
 * reported as it came.
 */
function refusal(doing: string, status: number, statusText: string): string {
  if (status === 401 || status === 403) return 'Higgsfield did not accept the key in HF_CREDENTIALS. Check that both parts were copied, with the colon between them, and save it again.';
  if (status === 429) return 'Higgsfield is limiting how fast this key can be used, so the image was not made. Try again in a minute.';
  return `Higgsfield refused ${doing} (${status} ${statusText}).`;
}

/**
 * Makes images with Higgsfield's API. This is the optional images add-on: it exists only
 * when HF_CREDENTIALS is set, and it bills the API balance behind that key.
 *
 * The API is submit, then poll: a POST starts a request and returns its id, and a status
 * address is checked until the request is completed, failed, or refused as unsafe. The
 * finished picture is downloaded straight away, because the address it is served from is
 * temporary; nothing that is saved ever points back at it.
 */
export function higgsfieldImages(options: HiggsfieldOptions): ImageMaker {
  const send = options.fetch ?? fetch;
  const pollMs = options.pollMs ?? 2500;
  const timeoutMs = options.timeoutMs ?? 180_000;
  const headers = { Authorization: `Key ${options.credentials}`, 'Content-Type': 'application/json', Accept: 'application/json' };

  const json = async (response: Response, doing: string): Promise<Record<string, unknown>> => {
    if (!response.ok) throw new Error(refusal(doing, response.status, response.statusText));
    return (await response.json()) as Record<string, unknown>;
  };

  return {
    billing: 'real',
    model: `higgsfield ${MODEL}`,
    usdEach: options.usdEach ?? ASSUMED_IMAGE_USD,

    async make(brief: ImageBrief): Promise<MadeImage> {
      const started = await json(
        await send(`${BASE}/${MODEL}`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ prompt: brief.prompt, quality: options.quality ?? 'medium', resolution: options.resolution ?? '1k', aspect_ratio: brief.aspect }),
        }),
        'the image request',
      );
      const id = started['request_id'] ?? started['id'];
      if (typeof id !== 'string') throw new Error('Higgsfield did not return a request id.');

      const deadline = Date.now() + timeoutMs;
      for (;;) {
        const status = await json(await send(`${BASE}/requests/${id}/status`, { headers }), 'the status check');
        if (status['status'] === 'completed') {
          const url = (status['images'] as { url?: unknown }[] | undefined)?.[0]?.url;
          if (typeof url !== 'string') throw new Error('Higgsfield finished the request but returned no image.');
          return download(send, url);
        }
        if (status['status'] === 'failed') throw new Error('Higgsfield could not make the image.');
        if (status['status'] === 'nsfw') throw new Error('Higgsfield refused the brief as unsafe.');
        if (Date.now() > deadline) throw new Error(`Higgsfield did not finish the image within ${Math.round(timeoutMs / 1000)} seconds.`);
        await new Promise((resolve) => setTimeout(resolve, pollMs));
      }
    },
  };
}

async function download(send: typeof fetch, url: string): Promise<MadeImage> {
  // No credentials here: the picture is on a file host, which has no business seeing the key.
  const response = await send(url);
  if (!response.ok) throw new Error(`The finished image could not be downloaded (${response.status}).`);
  const type = response.headers.get('content-type') ?? '';
  const extension = type.includes('jpeg') || /\.jpe?g(?:\?|$)/i.test(url) ? 'jpg' : type.includes('webp') || /\.webp(?:\?|$)/i.test(url) ? 'webp' : 'png';
  return { bytes: new Uint8Array(await response.arrayBuffer()), extension };
}

/** The add-on, if the environment has a key for it. Without one this is undefined and images are off. */
export function higgsfieldFromEnv(env: Record<string, string | undefined> = process.env): ImageMaker | undefined {
  const credentials = env['HF_CREDENTIALS']?.trim();
  if (!credentials) return undefined;
  if (!credentials.includes(':')) throw new Error('HF_CREDENTIALS should look like key-id:key-secret.');
  return higgsfieldImages({ credentials, usdEach: imageUsdFromEnv(env) });
}
