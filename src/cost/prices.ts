/**
 * List prices in US dollars per million tokens. Anthropic's are from
 * https://platform.claude.com/docs/en/about-claude/pricing (checked 2026-12-06). OpenAI's
 * are the Standard rates from https://developers.openai.com/api/docs/pricing (checked
 * 2026-12-13).
 *
 * Costs computed from this table are estimates for budgeting. The provider's console is the
 * record of what was actually billed.
 */

export interface Price {
  inputPerMTok: number;
  outputPerMTok: number;
}

interface ModelPricing extends Price {
  /** Some models charge more once the prompt passes a size threshold. */
  longPrompt?: { overInputTokens: number } & Price;
}

const PRICES: Record<string, ModelPricing> = {
  'claude-haiku-5-5': {
    inputPerMTok: 0.1,
    outputPerMTok: 0.5,
    longPrompt: { overInputTokens: 100_000, inputPerMTok: 0.5, outputPerMTok: 2.5 },
  },
  'claude-sonnet-5-5': { inputPerMTok: 2, outputPerMTok: 10 },
  'claude-opus-5-5': { inputPerMTok: 4, outputPerMTok: 20 },
  'claude-fable-5-2': { inputPerMTok: 8, outputPerMTok: 40 },
  // OpenAI charges more for a very long prompt. Its page shows the long rates for earlier
  // GPT-6 models as twice the input price and one and a half times the output; the size at
  // which they start, 272,000 tokens, is from a third-party summary of the page. No call
  // cubby makes comes near that size, so these lines are a precaution.
  'gpt-6-luna': { inputPerMTok: 0.1, outputPerMTok: 0.5, longPrompt: { overInputTokens: 272_000, inputPerMTok: 0.2, outputPerMTok: 0.75 } },
  'gpt-6.1-terra': { inputPerMTok: 1, outputPerMTok: 5, longPrompt: { overInputTokens: 272_000, inputPerMTok: 2, outputPerMTok: 7.5 } },
  'gpt-6.2-sol': { inputPerMTok: 2, outputPerMTok: 10, longPrompt: { overInputTokens: 272_000, inputPerMTok: 4, outputPerMTok: 15 } },
  'gpt-6.3-astra': { inputPerMTok: 8, outputPerMTok: 40, longPrompt: { overInputTokens: 272_000, inputPerMTok: 16, outputPerMTok: 60 } },
};

/**
 * What one web search costs on top of the tokens: $10 for 1,000 searches, which is what both
 * providers' pages list.
 */
export const SEARCH_USD = 0.01;

/**
 * What a search is assumed to add to the input, in tokens. The pages a search returns are
 * read by the model and billed as input, and how long they are is not known until they
 * arrive. This is a guess on the high side, used only to check a call against the caps
 * before it is made. The log records what was really used: about 11,000 to 13,000 a search
 * in the first real run.
 */
export const SEARCH_INPUT_TOKENS = 15_000;

/**
 * A model missing from the table is priced as the most expensive one in it. Guessing high
 * makes a cap stop a job early; guessing low would let it overspend.
 */
const UNKNOWN_MODEL_PRICE: Price = Object.values(PRICES).reduce((max, p) => (p.outputPerMTok > max.outputPerMTok ? p : max));

export function isKnownModel(model: string): boolean {
  return model in PRICES;
}

export function priceFor(model: string, inputTokens: number): Price {
  const pricing = PRICES[model];
  if (!pricing) return UNKNOWN_MODEL_PRICE;
  if (pricing.longPrompt && inputTokens > pricing.longPrompt.overInputTokens) return pricing.longPrompt;
  return pricing;
}

export function costUsd(model: string, inputTokens: number, outputTokens: number): number {
  const price = priceFor(model, inputTokens);
  return (inputTokens * price.inputPerMTok + outputTokens * price.outputPerMTok) / 1_000_000;
}
