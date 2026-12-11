import type { MeteredCall } from '../cost/meter.ts';

/** Thrown when a reply was cut short at its allowance and again at twice that. */
export class OutOfRoom extends Error {
  override readonly name = 'OutOfRoom';

  constructor(member: string, allowance: number) {
    super(
      `${member} ran out of room twice, the second time with ${allowance} tokens to write in, so the reply was cut short. ` +
        'Try a model that thinks less, or raise OUTPUT_ALLOWANCE in src/team/run.ts.',
    );
  }
}

/**
 * Gives a reply that was cut short one more try, with twice the allowance.
 *
 * A model that thinks before it writes spends that thinking from the same allowance as the
 * reply, and how much it thinks varies from one call to the next. A fixed allowance large
 * enough for the worst case would price every call at that worst case, and the cost caps
 * would stop jobs that had plenty left. So the allowance fits the usual case, and the
 * unusual one is paid for only when it happens.
 *
 * Both tries go through the meter: each is checked against the caps before it is made, and
 * each is logged and counted, including the first, which bought nothing.
 */
export function withSecondTry(call: MeteredCall): MeteredCall {
  return async (request) => {
    const first = await call(request);
    if (!first.cutShort) return first;

    const allowance = request.maxOutputTokens * 2;
    const second = await call({ ...request, maxOutputTokens: allowance });
    // Half a document saved as finished work would be worse than a job that says it failed.
    if (second.cutShort) throw new OutOfRoom(request.who.member, allowance);
    if (!first.searches && !second.searches) return second;
    // The first try's searches were paid for and their pages were real, so both are kept.
    return { ...second, searches: [...(first.searches ?? []), ...(second.searches ?? [])], searchesCharged: (first.searchesCharged ?? 0) + (second.searchesCharged ?? 0) };
  };
}
