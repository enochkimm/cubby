import type { Company } from '../company/types.ts';
import { coordinatorOf } from '../company/roles.ts';
import type { Step } from '../request/read.ts';
import { SEARCHES_PER_JOB } from '../search/ledger.ts';
import { SEARCH_USD, isKnownModel, priceFor } from './prices.ts';

/**
 * A guess at what a job will cost before it is run, so a person can choose a spending limit
 * and a model with their eyes open. It is a guess: the caps in meter.ts are what hold.
 *
 * The figures are what six recorded runs used with claude-haiku-5-5 in December 2026,
 * rounded up a little. A team that does not search read about 19,000 tokens and wrote
 * about 9,000 across its calls; one that searches read about 103,000, most of it the pages
 * it found, and wrote about 18,000; the front desk read about 6,000 and wrote about 1,600
 * for each team it graded, its summary included. Another model will think and write a
 * different amount for the same request, so its estimate is rougher than Haiku's.
 */
const TYPICAL = {
  team: { input: 20_000, output: 9_000 },
  searchingTeam: { input: 105_000, output: 18_000 },
  deskPerTeam: { input: 6_000, output: 1_600 },
};

/** The models a run can be given, cheapest first. Each later one is more capable and costs more. */
export const MODELS = [
  { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5' },
  { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5' },
  { id: 'claude-opus-5-5', name: 'Claude Opus 5.5' },
  { id: 'claude-fable-5-2', name: 'Claude Fable 5.2' },
] as const;

/** The least a job's limit can be set to. Below this the first call that searches would not fit. */
export const MIN_JOB_USD = 0.05;

export interface Estimate {
  usd: number;
  /** What the total is made of. */
  model: number;
  searches: number;
  pictures: number;
}

export interface EstimateOptions {
  company: Company;
  /** The steps the request was read into. */
  steps: Step[];
  /** The model to price, when it is not the company's own. */
  model?: string;
  /** How many pictures are allowed, and what one is expected to cost. */
  pictures?: number;
  pictureUsd?: number;
}

export function estimateJob({ company, steps, model = company.model, pictures = 0, pictureUsd = 0 }: EstimateOptions): Estimate {
  // Each call is far under the size at which a model's long-prompt price starts, so the
  // ordinary price applies even though a team's calls add up to more than that.
  const price = priceFor(model, 0);
  const tokens = (use: { input: number; output: number }) => (use.input * price.inputPerMTok + use.output * price.outputPerMTok) / 1_000_000;

  const teams = [...new Set(steps.map((step) => step.team))].map((id) => company.teams.find((team) => team.id === id));
  const searching = teams.filter((team) => team?.members.some((member) => member.searchesWeb));
  let forModel = 0;
  for (const team of teams) forModel += tokens(searching.includes(team) ? TYPICAL.searchingTeam : TYPICAL.team);
  if (coordinatorOf(company)) forModel += teams.length * tokens(TYPICAL.deskPerTeam);

  // A team that can search has used close to the whole job's allowance each time so far.
  const forSearches = searching.length > 0 ? SEARCHES_PER_JOB * SEARCH_USD : 0;
  // Pictures are only asked for by a team with someone who makes them.
  const makers = teams.filter((team) => team?.members.some((member) => member.makesImages)).length;
  const forPictures = makers > 0 ? pictures * pictureUsd : 0;
  return { usd: forModel + forSearches + forPictures, model: forModel, searches: forSearches, pictures: forPictures };
}

/**
 * The most capable model whose estimate fits a limit, with a fifth of the limit kept in
 * hand because an estimate is not a promise. When none fits, the cheapest is the answer:
 * it is the one that gets furthest before the limit stops it.
 */
export function modelFor(limitUsd: number, options: Omit<EstimateOptions, 'model'>): string {
  const fitting = MODELS.filter((model) => estimateJob({ ...options, model: model.id }).usd <= limitUsd * 0.8);
  return (fitting.at(-1) ?? MODELS[0]).id;
}

/** True for a model a run may be given: one in the list above, with a known price. */
export function isOffered(model: string): boolean {
  return isKnownModel(model) && MODELS.some((offered) => offered.id === model);
}
