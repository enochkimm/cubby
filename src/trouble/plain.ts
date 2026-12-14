/**
 * Turns an error from the model provider into words a person can act on.
 *
 * A run can fail for reasons that have nothing to do with the request: a key that was
 * mistyped, an account with no credit, a service having a bad hour. The provider reports
 * each as a status code and a line of JSON. This file says what happened and what to do
 * about it, and keeps the original for anyone who needs to look further.
 *
 * The codes are Anthropic's, from its API reference: 401 for the key, 402 for billing, 403
 * for permission, 404 for an unknown model, 413 for size, 429 for rate, and 500, 504 and 529
 * for trouble on its side. OpenAI uses the same numbers for the same things, with two
 * differences read from the words it sends. An account out of credit or at a spending limit
 * comes as a 429, the number for going too fast, marked insufficient_quota or with a code
 * ending spend_limit_exceeded or usage_limit_exceeded
 * (https://developers.openai.com/api/docs/guides/error-codes). A prompt too long for the
 * model comes as a 400 marked context_length_exceeded.
 */
import { PROVIDERS } from '../model/provider.ts';
import type { Provider } from '../model/provider.ts';

/** What kind of thing went wrong, for callers that offer a way to fix it. */
export type Trouble = 'key' | 'billing' | 'permission' | 'model' | 'too-large' | 'rate' | 'busy' | 'network' | 'request';

export interface Plain {
  trouble: Trouble;
  /** What happened and what to do, in two short sentences. */
  says: string;
  /** The provider's own words, for a bug report. Never holds a key. */
  detail: string;
}

/** What to tell the person, given whose service it was and where its settings are. */
function saysFor(provider: Provider): Record<Trouble, string> {
  const { name, console: settings } = PROVIDERS[provider];
  return {
    key: `${name} did not accept the API key. Check that the whole key was copied and that it has not been deleted in ${settings}, then save it again.`,
    billing: `The ${name} account behind this key cannot be charged. Add credit or fix the payment details in ${settings}, under Billing, then try again.`,
    permission: `This API key is not allowed to do what the run asked for. Check what the key may use in ${settings}, or use another key.`,
    model: `${name} does not know the model this company asks for. Check the model name in the company file.`,
    'too-large': `The request was too large for ${name} to accept. Try a shorter request.`,
    rate: `${name} is limiting how fast this key can be used. Wait a minute, then start the request again.`,
    busy: `${name}'s service is busy or having trouble. Nothing is wrong on your side. Try again in a few minutes.`,
    network: `cubby could not reach ${name}. Check the internet connection, then try again.`,
    request: `${name} refused the request. If the account has a spending limit, it may have been reached. Otherwise this is a fault in cubby, and the detail below is what to report.`,
  };
}

/** Network failures as Node and the SDK name them. */
const UNREACHABLE = /ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|UND_ERR|fetch failed|Connection error|timed out/iu;

function troubleOf(status: number | undefined, type: string, message: string): Trouble | undefined {
  // An account out of credit is reported as a plain bad request by Anthropic and as a rate
  // limit by OpenAI, so the words decide it before the status does.
  if (status === 402 || type === 'billing_error' || /credit balance|billing|insufficient_quota|current quota|(spend|usage)_limit_exceeded/iu.test(`${type} ${message}`)) return 'billing';
  if (status === 401 || type === 'authentication_error') return 'key';
  if (status === 403 || type === 'permission_error') return 'permission';
  if (status === 404 || type === 'not_found_error' || /model_not_found/u.test(message)) return 'model';
  if (status === 413 || type === 'request_too_large' || /context_length_exceeded/u.test(message)) return 'too-large';
  if (status === 429 || type === 'rate_limit_error') return 'rate';
  if ((status !== undefined && status >= 500) || type === 'api_error' || type === 'overloaded_error' || type === 'timeout_error') return 'busy';
  if (status === 400 || type === 'invalid_request_error') return 'request';
  return undefined;
}

/** Reads a property without trusting the shape of what was thrown. */
function field(from: unknown, name: string): unknown {
  return typeof from === 'object' && from !== null ? (from as Record<string, unknown>)[name] : undefined;
}

/**
 * The plain account of an error, or undefined when it is not one of the provider's and
 * should be shown as it is. An error raised by cubby itself already says what to do.
 */
export function plainError(error: unknown, provider: Provider = 'anthropic'): Plain | undefined {
  const says = saysFor(provider);
  const message = error instanceof Error ? error.message : String(error);
  const status = typeof field(error, 'status') === 'number' ? (field(error, 'status') as number) : undefined;
  // Anthropic's SDK keeps the response body on the error: { type: 'error', error: { type, message } }.
  // OpenAI's keeps the inner object, and puts its type and a short code on the error itself.
  const inner = field(field(error, 'error'), 'error');
  const type = String(field(inner, 'type') ?? field(error, 'type') ?? '');
  const said = String(field(inner, 'message') ?? '');
  const code = typeof field(error, 'code') === 'string' ? String(field(error, 'code')) : '';

  const trouble = troubleOf(status, type, `${message} ${said} ${code}`);
  if (trouble) return { trouble, says: says[trouble], detail: [status, type, code, said || message].filter(Boolean).join(' ') };

  const cause = field(error, 'cause');
  const fault = String(field(cause, 'code') ?? code);
  const name = error instanceof Error ? error.name : '';
  if (/APIConnection/u.test(name) || UNREACHABLE.test(`${message} ${fault}`)) {
    // An error cubby raised itself can mention a timeout too, and already reads plainly.
    if (name === 'Error' && !/fetch failed/iu.test(message)) return undefined;
    return { trouble: 'network', says: says.network, detail: [name, fault, message].filter(Boolean).join(' ') };
  }
  return undefined;
}
