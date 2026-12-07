/**
 * The one seam between the engine and a language model. The engine only ever asks for text
 * given text, so a real model, the scripted demo model and the stand-ins used in tests are
 * interchangeable.
 */

/** The five moments in a team's run when someone speaks. */
export type Phase = 'plan' | 'part' | 'draft' | 'review' | 'revise';

export interface ModelCall {
  model: string;
  system: string;
  prompt: string;
  /** Upper bound on the reply. The budget check prices the call as if all of it were used. */
  maxOutputTokens: number;
  /** Who is speaking and when. Used to attribute cost; the scripted model also picks its reply by it. */
  who: { team: string; member: string; phase: Phase };
}

export interface ModelReply {
  text: string;
  inputTokens: number;
  outputTokens: number;
}

export interface Model {
  /** "real" means calls cost money, which a person must have approved before the job starts. */
  billing: 'real' | 'simulated';
  /** Input size of a call, known before making it, so its worst-case cost can be checked against the caps. */
  countInputTokens(call: ModelCall): Promise<number>;
  complete(call: ModelCall): Promise<ModelReply>;
}
