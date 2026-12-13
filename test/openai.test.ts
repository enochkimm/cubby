import OpenAI from 'openai';
import { describe, expect, it } from 'vitest';
import { costUsd, isKnownModel } from '../src/cost/prices.ts';
import { runJob } from '../src/job/run.ts';
import { openaiModel } from '../src/model/openai.ts';
import type { ResponsesClient } from '../src/model/openai.ts';
import { PROVIDERS, providerOf } from '../src/model/provider.ts';
import type { ModelCall } from '../src/model/types.ts';
import { memoryStore } from '../src/store/memory.ts';
import { plainError } from '../src/trouble/plain.ts';
import { tinyCompany } from './helpers.ts';

const call: ModelCall = {
  model: 'gpt-6-luna',
  system: 'You are Ada.',
  prompt: 'Write the draft.',
  maxOutputTokens: 2500,
  who: { team: 'research', member: 'Ada', phase: 'draft' },
};

const message = (text: string) => ({ type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text, annotations: [] }] });
const usage = (input: number, output: number) => ({ input_tokens: input, output_tokens: output, total_tokens: input + output });

/** A stand-in for the API that records what it was sent and answers with a fixed response, or one made from the request. */
function fakeClient(response: object | ((body: Record<string, unknown>) => object)): { client: ResponsesClient; sent: Record<string, unknown>[] } {
  const sent: Record<string, unknown>[] = [];
  const client = {
    create: (body: Record<string, unknown>) => {
      sent.push(body);
      return Promise.resolve(typeof response === 'function' ? response(body) : response);
    },
    countInputTokens: (body: Record<string, unknown>) => {
      sent.push(body);
      return Promise.resolve({ input_tokens: 321 });
    },
  } as unknown as ResponsesClient;
  return { client, sent };
}

describe('whose model a name is', () => {
  it('takes gpt- names to be OpenAI\'s and everything else to be Anthropic\'s', () => {
    expect(providerOf('gpt-6-luna')).toBe('openai');
    expect(providerOf('claude-haiku-5-5')).toBe('anthropic');
    expect(providerOf('something-new')).toBe('anthropic');
    expect(PROVIDERS.openai.keyName).toBe('OPENAI_API_KEY');
  });

  it('has a price for each OpenAI model it lists', () => {
    for (const model of ['gpt-6-luna', 'gpt-6.1-terra', 'gpt-6.2-sol', 'gpt-6.3-astra']) expect(isKnownModel(model)).toBe(true);
    expect(costUsd('gpt-6.2-sol', 100_000, 100_000)).toBeCloseTo(1.2);
    // A prompt past the long-prompt size is priced at the dearer rate.
    expect(costUsd('gpt-6.2-sol', 300_000, 0)).toBeCloseTo(1.2);
  });
});

describe('the OpenAI model', () => {
  it('sends the system prompt, the prompt and the output allowance, and asks for the reply not to be kept', async () => {
    const { client, sent } = fakeClient({ status: 'completed', output: [message('Hi.')], usage: usage(10, 2) });
    await openaiModel(client).complete(call);
    expect(sent[0]).toEqual({ model: 'gpt-6-luna', instructions: 'You are Ada.', input: 'Write the draft.', reasoning: { effort: 'low' }, max_output_tokens: 2500, store: false });
  });

  it('returns the text and what was used, thinking included', async () => {
    const { client } = fakeClient({ status: 'completed', output: [{ type: 'reasoning', id: 'r', summary: [] }, message('# Title\n'), message('Body.')], usage: usage(400, 90) });
    await expect(openaiModel(client).complete(call)).resolves.toEqual({ text: '# Title\nBody.', inputTokens: 400, outputTokens: 90, cutShort: false });
  });

  it('asks the API for the input size rather than guessing it', async () => {
    const { client, sent } = fakeClient({});
    await expect(openaiModel(client).countInputTokens(call)).resolves.toBe(321);
    expect(sent[0]).toEqual({ model: 'gpt-6-luna', instructions: 'You are Ada.', input: 'Write the draft.', reasoning: { effort: 'low' } });
  });

  it('returns a reply that ran out of room as cut short, with what it cost, and does not throw', async () => {
    const { client } = fakeClient({ status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' }, output: [{ type: 'reasoning', id: 'r', summary: [] }], usage: usage(50, 2500) });
    await expect(openaiModel(client).complete(call)).resolves.toEqual({ text: '', inputTokens: 50, outputTokens: 2500, cutShort: true });
  });

  it('fails in words when the API reports the reply as failed', async () => {
    const { client } = fakeClient({ status: 'failed', error: { code: 'server_error', message: 'Something went wrong.' }, output: [] });
    await expect(openaiModel(client).complete(call)).rejects.toThrow('OpenAI could not finish the reply. Something went wrong.');
  });
});

describe('the OpenAI model, searching', () => {
  const searching = { ...call, search: { maxUses: 2 } };
  const found = {
    status: 'completed',
    output: [
      message('I will look that up.'),
      { type: 'web_search_call', id: 'ws_1', status: 'completed', action: { type: 'search', queries: ['cosy puzzle games 2026', 'mail sorting game'], sources: [{ type: 'url', url: 'https://www.example.org/a' }, { type: 'url', url: 'https://example.org/b' }] } },
      { type: 'web_search_call', id: 'ws_2', status: 'completed', action: { type: 'open_page', url: 'https://example.org/c' } },
      { type: 'web_search_call', id: 'ws_3', status: 'failed', action: { type: 'search', query: 'third try' } },
      message('Two games stand out ([example.org](https://example.org/a?utm_source=openai)).'),
    ],
    usage: usage(9000, 300),
  };

  it('turns search on, holds it to the number allowed and asks for the pages each search read', async () => {
    const { client, sent } = fakeClient(found);
    await openaiModel(client).complete(searching);
    expect(sent[0]).toMatchObject({ tools: [{ type: 'web_search' }], max_tool_calls: 2, include: ['web_search_call.action.sources'] });
  });

  it('gives only the answer written after the last search', async () => {
    const reply = await openaiModel(fakeClient(found).client).complete(searching);
    expect(reply.text).toBe('Two games stand out ([example.org](https://example.org/a?utm_source=openai)).');
  });

  it('lists each search with the pages it read, a page it opened among them, and says when one failed', async () => {
    const reply = await openaiModel(fakeClient(found).client).complete(searching);
    expect(reply.searches).toEqual([
      {
        query: 'cosy puzzle games 2026; mail sorting game',
        found: [
          { url: 'https://www.example.org/a', title: 'example.org' },
          { url: 'https://example.org/b', title: 'example.org' },
          { url: 'https://example.org/c', title: 'example.org' },
        ],
      },
      { query: 'third try', found: [], failed: 'the search failed' },
    ]);
  });

  it('counts every tool call that completed as a search paid for, and not the one that failed', async () => {
    const reply = await openaiModel(fakeClient(found).client).complete(searching);
    expect(reply.searchesCharged).toBe(2);
  });
});

describe('a whole job on an OpenAI model', () => {
  it('runs through the same engine, is priced as that model and keeps its sources checkable', async () => {
    const company = tinyCompany({ model: 'gpt-6.2-sol' });
    const answer = (body: Record<string, unknown>) => {
      const system = String(body['instructions']);
      const prompt = String(body['input']);
      const searching = Array.isArray(body['tools']);
      const text = /VERDICT/u.test(prompt + system)
        ? 'VERDICT: approve'
        : /GRADE/u.test(prompt + system)
          ? 'GRADE: pass'
          : '# A piece\n\nA finding ([example.org](https://example.org/a?utm_source=openai)) and another ([example.org](https://example.org/b?utm_source=openai)).';
      return {
        status: 'completed',
        output: [...(searching ? [{ type: 'web_search_call', id: 'ws', status: 'completed', action: { type: 'search', queries: ['q'], sources: [{ type: 'url', url: 'https://example.org/a' }, { type: 'url', url: 'https://example.org/b' }] } }] : []), message(text)],
        usage: usage(1000, 200),
      };
    };
    const { client, sent } = fakeClient(answer);
    const store = memoryStore();
    const record = await runJob({ company, request: 'research: look into it', steps: [{ team: 'research', task: 'look into it', stage: 0 }], route: 'named', model: { ...openaiModel(client), billing: 'simulated' }, store, id: 'job-openai' });
    expect(record.status).toBe('done');
    expect(sent.every((body) => body['model'] === 'gpt-6.2-sol')).toBe(true);
    const calls = sent.filter((body) => 'max_output_tokens' in body).length;
    // Each call used 1,000 tokens in and 200 out, at $2 and $10 a million.
    expect(record.usd).toBeGreaterThanOrEqual(calls * costUsd('gpt-6.2-sol', 1000, 200) - 1e-9);
  });
});

describe('an OpenAI error in plain words', () => {
  const refused = (status: number, body: { type?: string; code?: string; message: string }) => OpenAI.APIError.generate(status, { error: body }, undefined, new Headers());

  it('names OpenAI and where its settings are', () => {
    const plain = plainError(refused(401, { type: 'invalid_request_error', code: 'invalid_api_key', message: 'Incorrect API key provided.' }), 'openai');
    expect(plain?.trouble).toBe('key');
    expect(plain?.says).toContain('OpenAI did not accept the API key');
    expect(plain?.says).not.toContain('Claude');
    expect(plain?.detail).toContain('invalid_api_key');
  });

  it('reads an account out of credit as billing, though it comes as a rate limit', () => {
    expect(plainError(refused(429, { type: 'insufficient_quota', code: 'insufficient_quota', message: 'You exceeded your current quota.' }), 'openai')?.trouble).toBe('billing');
    expect(plainError(refused(429, { type: 'invalid_request_error', code: 'project_spend_limit_exceeded', message: 'Your project reached its spend limit.' }), 'openai')?.trouble).toBe('billing');
    expect(plainError(refused(429, { type: 'requests', code: 'rate_limit_exceeded', message: 'Rate limit reached.' }), 'openai')?.trouble).toBe('rate');
  });

  it('reads an unknown model and a prompt too long for the model', () => {
    expect(plainError(refused(404, { type: 'invalid_request_error', code: 'model_not_found', message: 'The model does not exist.' }), 'openai')?.trouble).toBe('model');
    expect(plainError(refused(400, { type: 'invalid_request_error', code: 'context_length_exceeded', message: 'Too many tokens.' }), 'openai')?.trouble).toBe('too-large');
  });

  it('still names Anthropic when nothing says otherwise', () => {
    expect(plainError(Object.assign(new Error('x'), { status: 401 }))?.says).toContain('Anthropic did not accept');
  });
});
