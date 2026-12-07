import Anthropic from '@anthropic-ai/sdk';
import type { Model, ModelCall } from './types.ts';

/** The two SDK methods this file uses. Tests pass a stand-in with the same shape. */
export type MessagesClient = { messages: Pick<Anthropic['messages'], 'create' | 'countTokens'> };

/**
 * Claude, through the Anthropic API. The key is read from the ANTHROPIC_API_KEY environment
 * variable by the SDK; it is never passed around or logged here.
 */
export function anthropicModel(client: MessagesClient = new Anthropic()): Model {
  const body = (call: ModelCall) => ({
    model: call.model,
    system: call.system,
    messages: [{ role: 'user' as const, content: call.prompt }],
  });

  return {
    billing: 'real',

    // Counting is a separate, free API call. It is what lets the cost caps be checked before
    // a call is paid for rather than after.
    async countInputTokens(call) {
      const count = await client.messages.countTokens(body(call));
      return count.input_tokens;
    },

    async complete(call) {
      const message = await client.messages.create({ ...body(call), max_tokens: call.maxOutputTokens });

      // A reply can open with thinking blocks. Only the text blocks are the answer.
      const text = message.content.map((block) => (block.type === 'text' ? block.text : '')).join('');
      if (!text.trim() && message.stop_reason === 'max_tokens') {
        throw new Error(`${call.who.member} used the whole output allowance before writing anything. Try a model that thinks less, or raise the allowance in team/run.ts.`);
      }

      const usage = message.usage;
      return {
        text,
        // Cached input is billed at a different rate. Counting it at the full rate overstates
        // the cost slightly, which is the safe direction for a cap.
        inputTokens: usage.input_tokens + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0),
        outputTokens: usage.output_tokens,
      };
    },
  };
}
