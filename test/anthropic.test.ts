import { describe, expect, it } from 'vitest';
import { anthropicModel } from '../src/model/anthropic.ts';
import type { MessagesClient } from '../src/model/anthropic.ts';
import type { ModelCall } from '../src/model/types.ts';

const call: ModelCall = {
  model: 'claude-haiku-5-5',
  system: 'You are Ada.',
  prompt: 'Write the draft.',
  maxOutputTokens: 2500,
  who: { team: 'research', member: 'Ada', phase: 'draft' },
};

/** A stand-in for the SDK client that records what it was sent and answers with a fixed message. */
function fakeClient(message: object): { client: MessagesClient; sent: Record<string, unknown>[] } {
  const sent: Record<string, unknown>[] = [];
  const client = {
    messages: {
      create: (body: Record<string, unknown>) => {
        sent.push(body);
        return Promise.resolve(message);
      },
      countTokens: (body: Record<string, unknown>) => {
        sent.push(body);
        return Promise.resolve({ input_tokens: 321 });
      },
    },
  } as unknown as MessagesClient;
  return { client, sent };
}

describe('the Anthropic model', () => {
  it('bills real money', () => {
    expect(anthropicModel(fakeClient({}).client).billing).toBe('real');
  });

  it('sends the system prompt, the prompt and the output allowance', async () => {
    const { client, sent } = fakeClient({ content: [{ type: 'text', text: 'Hi.' }], stop_reason: 'end_turn', usage: { input_tokens: 10, output_tokens: 2 } });
    await anthropicModel(client).complete(call);
    expect(sent[0]).toEqual({
      model: 'claude-haiku-5-5',
      system: 'You are Ada.',
      messages: [{ role: 'user', content: 'Write the draft.' }],
      max_tokens: 2500,
    });
  });

  it('returns only the text of a reply that opens with thinking', async () => {
    const { client } = fakeClient({
      content: [
        { type: 'thinking', thinking: '', signature: 'x' },
        { type: 'text', text: '# Title\n' },
        { type: 'text', text: 'Body.' },
      ],
      stop_reason: 'end_turn',
      usage: { input_tokens: 400, output_tokens: 90, cache_creation_input_tokens: 5, cache_read_input_tokens: null },
    });
    await expect(anthropicModel(client).complete(call)).resolves.toEqual({ text: '# Title\nBody.', inputTokens: 405, outputTokens: 90 });
  });

  it('asks the API for the input size rather than guessing it', async () => {
    const { client, sent } = fakeClient({});
    await expect(anthropicModel(client).countInputTokens(call)).resolves.toBe(321);
    expect(sent[0]).not.toHaveProperty('max_tokens');
  });

  it('says so when the allowance ran out before any text was written', async () => {
    const { client } = fakeClient({ content: [{ type: 'thinking', thinking: '', signature: 'x' }], stop_reason: 'max_tokens', usage: { input_tokens: 400, output_tokens: 2500 } });
    await expect(anthropicModel(client).complete(call)).rejects.toThrow('output allowance');
  });
});
