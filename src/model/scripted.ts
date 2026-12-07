import { setTimeout as sleep } from 'node:timers/promises';
import type { Model, ModelCall } from './types.ts';

/**
 * Replies by speaker and moment, keyed as "team/member/phase", for example "design/Sunniva/draft".
 * A grade also names the team it is for: "front-desk/Noor/grade:design".
 */
export type Script = Record<string, string>;

export function scriptKey(who: ModelCall['who']): string {
  return `${who.team}/${who.member}/${who.phase}${who.about ? `:${who.about}` : ''}`;
}

/**
 * A model that answers from a script. It is what the demo runs on: the engine does everything
 * it does in a real run (reads the request, checks rules and caps, hands work on, saves
 * files), and only the words come from a file.
 *
 * Token counts are estimated at four characters each, close enough to show what a run of this
 * size would cost at list price. Nothing is charged.
 */
export function scriptedModel(script: Script, options: { delayMs?: number } = {}): Model {
  const tokens = (text: string) => Math.ceil(text.length / 4);

  return {
    billing: 'simulated',

    countInputTokens: (call) => Promise.resolve(tokens(call.system + call.prompt)),

    async complete(call) {
      const reply = script[scriptKey(call.who)];
      if (reply === undefined) throw new Error(`The demo script has no reply for "${scriptKey(call.who)}".`);
      // A pause between replies, so a person watching can follow who is doing what.
      if (options.delayMs) await sleep(options.delayMs);
      return { text: reply, inputTokens: tokens(call.system + call.prompt), outputTokens: tokens(reply) };
    },
  };
}
