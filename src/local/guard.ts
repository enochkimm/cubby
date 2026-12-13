import { timingSafeEqual } from 'node:crypto';

/** The parts of a request the guard looks at. */
export interface Asked {
  method: string;
  /** The path, without any query. */
  path: string;
  headers: Record<string, string | string[] | undefined>;
}

/**
 * Decides whether the local app should answer a request, and returns why not when it
 * should not.
 *
 * The app runs on the person's own computer and can do two things worth protecting: save
 * an API key and start a run that spends money. Any website open in the same browser can
 * send requests to an address on this computer, so listening only locally is not enough.
 * Three checks close that:
 *
 *   - The request must be addressed to this app by its local name. A page that has tricked
 *     the browser into treating its own domain as this computer still sends its own name.
 *   - A request from a page must come from the app's own page, not another site's.
 *   - Everything but opening the session and showing a picture must carry a code that
 *     is made fresh each time the app starts and handed only to the app's own page.
 *     Another site cannot read that code, and cannot send the header that carries it.
 */
export function refusal(asked: Asked, expect: { port: number; token: string }): string | null {
  const own = [`127.0.0.1:${expect.port}`, `localhost:${expect.port}`];
  const one = (name: string) => {
    const value = asked.headers[name];
    return Array.isArray(value) ? value[0] : value;
  };

  if (!own.includes(one('host') ?? '')) return 'This app only answers requests addressed to it on this computer.';

  const origin = one('origin');
  if (origin !== undefined && !own.some((host) => origin === `http://${host}`)) return 'This app only answers its own page.';
  const site = one('sec-fetch-site');
  if (site !== undefined && site !== 'same-origin' && site !== 'none') return 'This app only answers its own page.';

  if (!asked.path.startsWith('/api/')) return null;
  const open = asked.method === 'GET' && (asked.path === '/api/session' || /^\/api\/runs\/[^/]+\/pictures\/[^/]+$/u.test(asked.path));
  if (open) return null;

  if (!sameText(one('x-cubby-token') ?? '', expect.token)) return 'This request does not carry the code this app gave its page.';
  if (asked.method === 'POST' && !(one('content-type') ?? '').startsWith('application/json')) return 'This app only accepts JSON.';
  return null;
}

/** Compares two strings in the same time whether they differ early or late. */
function sameText(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
