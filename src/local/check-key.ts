import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';
import { PROVIDERS } from '../model/provider.ts';
import type { Provider } from '../model/provider.ts';
import { plainError } from '../trouble/plain.ts';
import type { KeyName } from './keys.ts';
import type { KeyCheck } from './server.ts';

/** How long to wait for the answer before saving the key unchecked. */
const PATIENCE_MS = 8000;

/** Lists one model with a key, which is a free call that writes nothing and spends nothing. */
const ASK: Record<Provider, (key: string) => Promise<unknown>> = {
  anthropic: (apiKey) => new Anthropic({ apiKey, maxRetries: 0, timeout: PATIENCE_MS }).models.list({ limit: 1 }),
  openai: async (apiKey) => {
    await new OpenAI({ apiKey, maxRetries: 0, timeout: PATIENCE_MS }).models.list();
  },
};

/**
 * Asks a model provider whether it accepts a key, by listing its models. Only a plain "no"
 * to the key refuses it. Anything else, such as no connection, leaves the key unchecked
 * rather than turning a good one away. `ask` is the call to make, which tests replace.
 *
 * A Higgsfield key is not checked: this project knows of no call to its API that is free.
 * A bad one shows up, in plain words, the first time an image is asked for.
 */
export async function checkKey(name: KeyName, value: string, ask: Record<Provider, (key: string) => Promise<unknown>> = ASK): Promise<KeyCheck> {
  if (name === 'higgsfield') return { verdict: 'unchecked' };
  try {
    await ask[name](value);
    return { verdict: 'accepted' };
  } catch (error) {
    const { name: provider, console: settings } = PROVIDERS[name];
    if (plainError(error, name)?.trouble === 'key') {
      return { verdict: 'refused', why: `${provider} did not accept that key. Check that the whole key was copied and that it has not been deleted in ${settings}.` };
    }
    return { verdict: 'unchecked' };
  }
}
