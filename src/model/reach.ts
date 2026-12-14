import { anthropicModel } from './anthropic.ts';
import { openaiModel } from './openai.ts';
import { providerOf } from './provider.ts';
import type { Model } from './types.ts';

/** The way to reach whoever makes a model. Each provider's file reads its own key from the environment. */
export function modelFor(model: string): Model {
  return providerOf(model) === 'openai' ? openaiModel() : anthropicModel();
}
