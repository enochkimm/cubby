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
 * for trouble on its side.
 */

/** What kind of thing went wrong, for callers that offer a way to fix it. */
export type Trouble = 'key' | 'billing' | 'permission' | 'model' | 'too-large' | 'rate' | 'busy' | 'network' | 'request';

export interface Plain {
  trouble: Trouble;
  /** What happened and what to do, in two short sentences. */
  says: string;
  /** The provider's own words, for a bug report. Never holds a key. */
  detail: string;
}

const SAYS: Record<Trouble, string> = {
  key: 'Anthropic did not accept the API key. Check that the whole key was copied and that it has not been deleted in the Claude Console, then save it again.',
  billing: 'The Anthropic account behind this key cannot be charged. Add credit or fix the payment details in the Claude Console, under Billing, then try again.',
  permission: 'This API key is not allowed to do what the run asked for. Check what the key may use in the Claude Console, or use another key.',
  model: 'Anthropic does not know the model this company asks for. Check the model name in the company file.',
  'too-large': 'The request was too large for Anthropic to accept. Try a shorter request.',
  rate: 'Anthropic is limiting how fast this key can be used. Wait a minute, then start the request again.',
  busy: "Anthropic's service is busy or having trouble. Nothing is wrong on your side. Try again in a few minutes.",
  network: 'cubby could not reach Anthropic. Check the internet connection, then try again.',
  request: 'Anthropic refused the request. If the account has a spending limit, it may have been reached. Otherwise this is a fault in cubby, and the detail below is what to report.',
};

/** Network failures as Node and the SDK name them. */
const UNREACHABLE = /ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|UND_ERR|fetch failed|Connection error|timed out/iu;

function troubleOf(status: number | undefined, type: string, message: string): Trouble | undefined {
  // An account out of credit is reported as a plain bad request, so the words decide it.
  if (status === 402 || type === 'billing_error' || /credit balance|billing/iu.test(message)) return 'billing';
  if (status === 401 || type === 'authentication_error') return 'key';
  if (status === 403 || type === 'permission_error') return 'permission';
  if (status === 404 || type === 'not_found_error') return 'model';
  if (status === 413 || type === 'request_too_large') return 'too-large';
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
export function plainError(error: unknown): Plain | undefined {
  const message = error instanceof Error ? error.message : String(error);
  const status = typeof field(error, 'status') === 'number' ? (field(error, 'status') as number) : undefined;
  // The SDK keeps the response body on the error: { type: 'error', error: { type, message } }.
  const inner = field(field(error, 'error'), 'error');
  const type = String(field(inner, 'type') ?? field(error, 'type') ?? '');
  const said = String(field(inner, 'message') ?? '');

  const trouble = troubleOf(status, type, `${message} ${said}`);
  if (trouble) return { trouble, says: SAYS[trouble], detail: [status, type, said || message].filter(Boolean).join(' ') };

  const cause = field(error, 'cause');
  const code = String(field(cause, 'code') ?? field(error, 'code') ?? '');
  const name = error instanceof Error ? error.name : '';
  if (/APIConnection/u.test(name) || UNREACHABLE.test(`${message} ${code}`)) {
    // An error cubby raised itself can mention a timeout too, and already reads plainly.
    if (name === 'Error' && !/fetch failed/iu.test(message)) return undefined;
    return { trouble: 'network', says: SAYS.network, detail: [name, code, message].filter(Boolean).join(' ') };
  }
  return undefined;
}
