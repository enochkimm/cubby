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
 * The request for the second try. A first try that searched has used some or all of the
 * searches this reply was allowed, and the limit on searches is for the reply, not for each
 * try. So the second try is allowed only what is left, and is given what the first found
 * and had written, to finish from in place of searching it all again.
 */
function secondTry(request: Parameters<MeteredCall>[0], first: Awaited<ReturnType<MeteredCall>>, allowance: number): Parameters<MeteredCall>[0] {
  const { search, ...rest } = request;
  if (!search) return { ...request, maxOutputTokens: allowance };

  const left = Math.max(0, search.maxUses - (first.searchesCharged ?? 0));
  const pages = (first.searches ?? []).flatMap((made) => made.found).map((page) => `- ${page.title}: ${page.url}`);
  const carried = [
    'Your first reply to this was cut short before it ended, so it was not used. Write the complete reply now.',
    left > 0 ? `You have ${left} ${left === 1 ? 'search' : 'searches'} left for this reply, whatever was said above.` : 'You have no searches left for this reply, whatever was said above. Work from what the first reply found.',
    pages.length > 0 ? `The pages its searches returned:\n${pages.join('\n')}` : '',
    first.text.trim() ? `What it had written when it was cut off:\n<cut-short>\n${first.text.trim()}\n</cut-short>` : '',
  ].filter(Boolean);
  return { ...rest, maxOutputTokens: allowance, prompt: `${request.prompt}\n\n${carried.join('\n\n')}`, ...(left > 0 ? { search: { maxUses: left } } : {}) };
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
    const second = await call(secondTry(request, first, allowance));
    // Half a document saved as finished work would be worse than a job that says it failed.
    if (second.cutShort) throw new OutOfRoom(request.who.member, allowance);
    if (!first.searches && !second.searches) return second;
    // The first try's searches were paid for and their pages were real, so both are kept.
    return { ...second, searches: [...(first.searches ?? []), ...(second.searches ?? [])], searchesCharged: (first.searchesCharged ?? 0) + (second.searchesCharged ?? 0) };
  };
}
