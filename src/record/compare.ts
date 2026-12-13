import { MIN_JOB_USD } from '../cost/estimate.ts';

/**
 * How much room a run is given above what it usually costs. The estimate comes from what
 * Haiku wrote, and a larger model may write more, so a run held to the estimate itself
 * would often be stopped part-way and be no use as a comparison.
 */
const ROOM = 2;

const cents = (usd: number, round: (n: number) => number) => round(usd * 100 + (round === Math.floor ? 1e-6 : -1e-6)) / 100;

/**
 * The most one run of a comparison may spend: twice what it usually costs, or whatever is
 * left of the limit for the whole comparison when that is less. Null when what is left
 * would not cover even the usual cost, since starting a run that is expected to be stopped
 * spends money on nothing.
 */
export function capFor(estimateUsd: number, leftUsd: number): number | null {
  if (leftUsd + 1e-9 < Math.max(estimateUsd, MIN_JOB_USD)) return null;
  return Math.min(cents(Math.max(MIN_JOB_USD, estimateUsd * ROOM), Math.ceil), cents(leftUsd, Math.floor));
}

/** The short name a model's recording is filed under: claude-opus-5-5 is opus-5-5. */
export function shortName(model: string): string {
  return model.replace(/^claude-/, '');
}
