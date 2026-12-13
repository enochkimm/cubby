/**
 * The companies whose models cubby can ask. A company file names a model, and the model's
 * name says whose it is, so nothing else has to be configured to change provider.
 *
 * This file imports nothing, so anything may read the names without loading a provider's SDK.
 */
export type Provider = 'anthropic' | 'openai';

export const PROVIDERS: Record<Provider, { name: string; keyName: string; console: string }> = {
  anthropic: { name: 'Anthropic', keyName: 'ANTHROPIC_API_KEY', console: 'the Claude Console' },
  openai: { name: 'OpenAI', keyName: 'OPENAI_API_KEY', console: "OpenAI's platform settings" },
};

/** Whose model this is. OpenAI's are named gpt-…; anything else is taken to be Anthropic's, as it was before there was a choice. */
export function providerOf(model: string): Provider {
  return /^gpt-/u.test(model) ? 'openai' : 'anthropic';
}
