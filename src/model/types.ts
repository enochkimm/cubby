import type { Search } from '../search/ledger.ts';

/**
 * The one seam between the engine and a language model. The engine only ever asks for text
 * given text, so a real model, the scripted demo model and the stand-ins used in tests are
 * interchangeable.
 */

/**
 * The moments in a job when someone speaks. The first five happen inside a team; the last
 * three involve the coordinator, who grades a team's work ("grade"), may send it back once
 * ("redo", written by the team's lead), and sums up the job at the end ("summary").
 */
export type Phase = 'route' | 'plan' | 'part' | 'draft' | 'review' | 'revise' | 'grade' | 'redo' | 'summary';

export interface ModelCall {
  model: string;
  system: string;
  prompt: string;
  /** Upper bound on the reply. The budget check prices the call as if all of it were used. */
  maxOutputTokens: number;
  /**
   * Who is speaking and when. Used to attribute cost; the scripted model also picks its reply
   * by it. `about` names the team whose work a grade is for, since the coordinator grades many.
   */
  who: { team: string; member: string; phase: Phase; about?: string };
  /**
   * Lets the speaker search the web while answering, at most this many times. A model that
   * cannot search ignores it.
   */
  search?: { maxUses: number };
}

export interface ModelReply {
  text: string;
  inputTokens: number;
  outputTokens: number;
  /**
   * The reply stopped because its allowance ran out, not because it was finished. The text
   * may end mid-sentence, or be empty if the model was still thinking. It was paid for all
   * the same, so it is returned, not thrown, and the meter counts it like any other.
   */
  cutShort?: boolean;
  /** The searches made while answering, when the call allowed any. */
  searches?: Search[];
  /** How many of them were charged for. A search that failed is not. */
  searchesCharged?: number;
}

export interface Model {
  /** "real" means calls cost money, which a person must have approved before the job starts. */
  billing: 'real' | 'simulated';
  /** True for a model that can search the web when a call allows it. */
  searches?: boolean;
  /** Input size of a call, known before making it, so its worst-case cost can be checked against the caps. */
  countInputTokens(call: ModelCall): Promise<number>;
  complete(call: ModelCall): Promise<ModelReply>;
}
