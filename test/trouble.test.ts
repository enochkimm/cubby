import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it } from 'vitest';
import { BudgetStop } from '../src/cost/meter.ts';
import type { Stamped } from '../src/events.ts';
import { runJob } from '../src/job/run.ts';
import { readRequest } from '../src/request/read.ts';
import { memoryStore } from '../src/store/memory.ts';
import { plainError } from '../src/trouble/plain.ts';
import { fakeModel, tinyCompany } from './helpers.ts';

/** An error as the SDK raises it for a response with this status and body. */
function refusedWith(status: number, type: string, message: string): unknown {
  return Anthropic.APIError.generate(status, { type: 'error', error: { type, message } }, undefined, new Headers());
}

describe('errors from the provider, in plain words', () => {
  it('says the key was not accepted, and keeps what Anthropic said', () => {
    const plain = plainError(refusedWith(401, 'authentication_error', 'invalid x-api-key'));
    expect(plain?.trouble).toBe('key');
    expect(plain?.says).toContain('did not accept the API key');
    expect(plain?.detail).toBe('401 authentication_error invalid x-api-key');
  });

  it('tells an account out of credit from a badly made request, though both are a 400', () => {
    expect(plainError(refusedWith(400, 'invalid_request_error', 'Your credit balance is too low to access the Anthropic API.'))?.trouble).toBe('billing');
    expect(plainError(refusedWith(402, 'billing_error', 'There is an issue with your payment information.'))?.trouble).toBe('billing');
    expect(plainError(refusedWith(400, 'invalid_request_error', 'max_tokens: must be greater than 0'))?.trouble).toBe('request');
  });

  it('names each of the other refusals a person can do something about', () => {
    expect(plainError(refusedWith(403, 'permission_error', 'no'))?.trouble).toBe('permission');
    expect(plainError(refusedWith(404, 'not_found_error', 'model: claude-nope'))?.trouble).toBe('model');
    expect(plainError(refusedWith(413, 'request_too_large', 'too big'))?.trouble).toBe('too-large');
    expect(plainError(refusedWith(429, 'rate_limit_error', 'slow down'))?.trouble).toBe('rate');
  });

  it('says so when the trouble is on Anthropic\'s side or on the way there', () => {
    for (const [status, type] of [[500, 'api_error'], [504, 'timeout_error'], [529, 'overloaded_error']] as const) {
      expect(plainError(refusedWith(status, type, 'x'))?.says).toContain('Nothing is wrong on your side');
    }
    expect(plainError(new Anthropic.APIConnectionError({ message: 'Connection error.' }))?.trouble).toBe('network');
    expect(plainError(new TypeError('fetch failed', { cause: Object.assign(new Error('getaddrinfo'), { code: 'ENOTFOUND' }) }))?.trouble).toBe('network');
  });

  it('leaves alone an error cubby raised itself, which already says what to do', () => {
    expect(plainError(new Error('Higgsfield did not finish the image within 60 seconds.'))).toBeUndefined();
    expect(plainError(new BudgetStop('job', 0.25, 0.24, 0.02))).toBeUndefined();
    expect(plainError('just a string')).toBeUndefined();
  });
});

describe('a job that fails on the provider', () => {
  it('ends as failed with the plain account, the kind of trouble and the provider\'s words', async () => {
    const company = tinyCompany();
    const request = 'Research looks into kettles.';
    const reading = readRequest(request, company);
    if (!reading.ok) throw new Error(reading.problem);
    const model = fakeModel();
    model.complete = () => Promise.reject(refusedWith(401, 'authentication_error', 'invalid x-api-key'));
    const events: Stamped[] = [];

    const record = await runJob({ company, request, steps: reading.steps, model, store: memoryStore(), onEvent: (e) => events.push(e) });

    expect(record).toMatchObject({ status: 'failed', trouble: 'key', detail: '401 authentication_error invalid x-api-key' });
    expect(record.reason).toContain('Anthropic did not accept the API key');
    expect(events.at(-1)).toMatchObject({ type: 'job-finished', status: 'failed', trouble: 'key' });
  });
});
