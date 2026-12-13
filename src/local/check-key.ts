import Anthropic from '@anthropic-ai/sdk';
import { plainError } from '../trouble/plain.ts';
import type { KeyName } from './keys.ts';
import type { KeyCheck } from './server.ts';

/** How long to wait for the answer before saving the key unchecked. */
const PATIENCE_MS = 8000;

/**
 * Asks Anthropic whether it accepts a key, by listing its models, which is a free call that
 * writes nothing and spends nothing. Only a plain "no" to the key refuses it. Anything else,
 * such as no connection, leaves the key unchecked rather than turning a good one away.
 *
 * A Higgsfield key is not checked: this project knows of no call to its API that is free.
 * A bad one shows up, in plain words, the first time an image is asked for.
 */
export async function checkKey(name: KeyName, value: string): Promise<KeyCheck> {
  if (name !== 'anthropic') return { verdict: 'unchecked' };
  try {
    await new Anthropic({ apiKey: value, maxRetries: 0, timeout: PATIENCE_MS }).models.list({ limit: 1 });
    return { verdict: 'accepted' };
  } catch (error) {
    if (plainError(error)?.trouble === 'key') {
      return { verdict: 'refused', why: 'Anthropic did not accept that key. Check that the whole key was copied and that it has not been deleted in the Claude Console.' };
    }
    return { verdict: 'unchecked' };
  }
}
