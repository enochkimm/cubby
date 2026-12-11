import { describe, expect, it } from 'vitest';
import type { MeteredCall } from '../src/cost/meter.ts';
import { anthropicModel } from '../src/model/anthropic.ts';
import type { MessagesClient } from '../src/model/anthropic.ts';
import { withSecondTry } from '../src/model/room.ts';
import type { ModelCall, ModelReply } from '../src/model/types.ts';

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
    await expect(anthropicModel(client).complete(call)).resolves.toEqual({ text: '# Title\nBody.', inputTokens: 405, outputTokens: 90, cutShort: false });
  });

  it('asks the API for the input size rather than guessing it', async () => {
    const { client, sent } = fakeClient({});
    await expect(anthropicModel(client).countInputTokens(call)).resolves.toBe(321);
    expect(sent[0]).not.toHaveProperty('max_tokens');
  });

  it('returns a reply that ran out of room as cut short, with what it cost, and does not throw', async () => {
    const { client } = fakeClient({ content: [{ type: 'thinking', thinking: '', signature: 'x' }], stop_reason: 'max_tokens', usage: { input_tokens: 400, output_tokens: 2500 } });
    await expect(anthropicModel(client).complete(call)).resolves.toEqual({ text: '', inputTokens: 400, outputTokens: 2500, cutShort: true });
  });
});

describe('a reply that was cut short', () => {
  const whole: ModelReply = { text: 'All of it.', inputTokens: 10, outputTokens: 20 };
  const cut: ModelReply = { text: '', inputTokens: 10, outputTokens: 2500, cutShort: true };

  /** A metered call that answers with each reply in turn and records the allowance it was given. */
  function answering(...replies: ModelReply[]): { metered: MeteredCall; allowances: number[] } {
    const allowances: number[] = [];
    const metered: MeteredCall = (request) => {
      allowances.push(request.maxOutputTokens);
      const reply = replies[allowances.length - 1];
      return reply ? Promise.resolve(reply) : Promise.reject(new Error('asked more often than expected'));
    };
    return { metered, allowances };
  }

  it('is asked for once when the reply is whole', async () => {
    const { metered, allowances } = answering(whole);
    await expect(withSecondTry(metered)(call)).resolves.toBe(whole);
    expect(allowances).toEqual([2500]);
  });

  it('gets one more try at twice the allowance, through the same metered call', async () => {
    const { metered, allowances } = answering(cut, whole);
    await expect(withSecondTry(metered)(call)).resolves.toBe(whole);
    expect(allowances).toEqual([2500, 5000]);
  });

  it('fails by name when the second try is cut short too, and does not try a third time', async () => {
    const { metered, allowances } = answering(cut, { ...cut, text: 'Half a sent' });
    await expect(withSecondTry(metered)(call)).rejects.toMatchObject({ name: 'OutOfRoom', message: expect.stringContaining('Ada ran out of room twice') as string });
    expect(allowances).toEqual([2500, 5000]);
  });
});
