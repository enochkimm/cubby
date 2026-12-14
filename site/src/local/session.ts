import { useCallback, useEffect, useState } from 'react';
import type { Company } from '../../../src/company/types.ts';
import type { Recording, RunSummary } from '../../../src/recording.ts';

/** A company the local app can run requests for, with a few requests to start from. */
export interface Offer {
  id: string;
  company: Company;
  presets: { label: string; request: string }[];
  /** What the company has spent on real runs this month, which counts against its monthly cap. */
  monthUsd: number;
}

/** What a person may set for one run, beside the request. */
export interface Choices {
  limitUsd: number;
  model: string;
  pictures: number;
}

/** What the local app tells its page when the page opens. */
export interface Session {
  /** Sent back with every request, to show the request comes from this page. */
  token: string;
  /** Which keys the app has. It says only whether each is there. */
  keys: { anthropic: boolean; openai: boolean; higgsfield: boolean };
  running: { id: string; company: string; request: string; model: string; limitUsd: number } | null;
  companies: Offer[];
  /** What one picture is expected to cost. */
  pictureUsd: number;
}

/** Where the local app's API is, beside the page. On the public site nothing answers there. */
const API = `${import.meta.env.BASE_URL}api/`;

export function pictureAddress(run: string, name: string): string {
  return `${API}runs/${encodeURIComponent(run)}/pictures/${encodeURIComponent(name)}`;
}

/** The local app's API, as the page uses it. Every call carries the session's code. */
export interface Local {
  session: Session;
  /**
   * Saves a key. Resolves to whether its own service confirmed it: false means it was saved
   * without being checked. Throws with the reason if the key is refused, and then it is not saved.
   */
  saveKey(name: 'anthropic' | 'openai' | 'higgsfield', value: string): Promise<boolean>;
  /** Starts a run and returns its id. Throws with the reason if it cannot start. */
  start(company: string, request: string, choices: Choices): Promise<string>;
  /** Every run kept on this computer, newest first. */
  runs: RunSummary[];
  /** Asks again for the runs and for the session, whose spending figures move when a run ends. */
  refresh(): void;
  read(id: string): Promise<Recording>;
  /** Calls `tell` with each line of a run as it happens. Resolves when the run is over. */
  follow(id: string, tell: (line: unknown) => void, signal: AbortSignal): Promise<void>;
}

async function answer<T>(response: Response): Promise<T> {
  const body = (await response.json().catch(() => ({}))) as T & { problem?: string };
  if (!response.ok) throw new Error(body.problem ?? 'The local app did not answer.');
  return body;
}

/**
 * Finds out whether this page is being served by the local app, and if so gives the means
 * to use it. On the public site there is no local app: this returns null, and the page shows
 * recorded runs only. `undefined` means the question has not been answered yet.
 */
export function useLocal(): Local | null | undefined {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [runs, setRuns] = useState<RunSummary[]>([]);

  useEffect(() => {
    // The local app marks the page it serves. Without the mark this is the public site,
    // which has no API, so nothing is asked for.
    if (document.querySelector('meta[name="cubby-app"][content="local"]') === null) return setSession(null);
    void fetch(`${API}session`)
      .then((response) => (response.ok && response.headers.get('content-type')?.includes('json') ? (response.json() as Promise<Session>) : null))
      .catch(() => null)
      .then(setSession);
  }, []);

  const token = session?.token;
  const ask = useCallback(
    (path: string, body?: unknown) =>
      fetch(`${API}${path}`, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { 'x-cubby-token': token ?? '', ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
    [token],
  );

  const refresh = useCallback(() => {
    if (!token) return;
    void ask('runs')
      .then((response) => answer<RunSummary[]>(response))
      .then(setRuns)
      .catch(() => undefined);
    void fetch(`${API}session`)
      .then((response) => answer<Session>(response))
      // The code is the same for as long as the app runs, so only the figures are taken.
      .then((fresh) => setSession((current) => current && { ...current, companies: fresh.companies, keys: fresh.keys }))
      .catch(() => undefined);
  }, [ask, token]);
  useEffect(refresh, [refresh]);

  if (!session) return session;
  return {
    session,
    runs,
    refresh,
    async saveKey(name, value) {
      const { keys, checked } = await answer<{ keys: Session['keys']; checked?: boolean }>(await ask('keys', { name, value }));
      setSession((current) => current && { ...current, keys });
      return checked === true;
    },
    async start(company, request, choices) {
      return (await answer<{ id: string }>(await ask('runs', { company, request, ...choices }))).id;
    },
    async read(id) {
      return answer<Recording>(await ask(`runs/${encodeURIComponent(id)}`));
    },
    async follow(id, tell, signal) {
      const response = await fetch(`${API}runs/${encodeURIComponent(id)}/events`, { headers: { 'x-cubby-token': session.token }, signal });
      if (!response.ok || !response.body) throw new Error('The run could not be followed.');
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let held = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        held += value;
        const lines = held.split('\n');
        held = lines.pop() ?? '';
        for (const line of lines) if (line.trim()) tell(JSON.parse(line));
      }
    },
  };
}
