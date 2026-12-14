import type { Company, Team } from '../company/types.ts';
import { coordinatorOf } from '../company/roles.ts';
import type { Step } from '../request/read.ts';
import { SEARCHES_PER_JOB } from '../search/ledger.ts';
import { providerOf } from '../model/provider.ts';
import type { Provider } from '../model/provider.ts';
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

/**
 * OpenAI's models a run can be given, cheapest first. They are kept apart from the list
 * above because that list is also the four models the recorded comparison was run on.
 */
export const OPENAI_MODELS = [
  { id: 'gpt-6-luna', name: 'GPT-6 Luna' },
  { id: 'gpt-6.1-terra', name: 'GPT-6.1 Terra' },
  { id: 'gpt-6.2-sol', name: 'GPT-6.2 Sol' },
  { id: 'gpt-6.3-astra', name: 'GPT-6.3 Astra' },
] as const;

/** The models of one provider that a run can be given, cheapest first. */
export function modelsOf(provider: Provider): readonly { id: string; name: string }[] {
  return provider === 'openai' ? OPENAI_MODELS : MODELS;
}

/** A model's name as a person would say it, or its id when it is not one in the lists above. */
export function modelName(id: string): string {
  return modelsOf(providerOf(id)).find((model) => model.id === id)?.name ?? id;
}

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
 * How long each part of a job takes, in seconds, from what fourteen real runs with
 * claude-haiku-5-5 took in December 2026. A team that searches waits on its searches and
 * reads what they return. A picture is made by another service, one at a time.
 *
 * A team's turn was longer in a larger job: about 30 to 45 seconds when two teams shared a
 * request, about 65 when six did, because a request that needs every team asks more of each
 * and hands each more to read. `team` is the turn in a job of one team, and `perTeamOnJob`
 * is what each further team on the job adds to it.
 *
 * The other models have been timed once each, on one two-team request: Haiku took 59
 * seconds, Sonnet 68, Opus 115 and Fable 98. That is too little to give each its own figures.
 */
export const TYPICAL_SECONDS = { team: 40, perTeamOnJob: 5, searchingTeam: 85, summary: 7, choosing: 2, picture: 30 };

/** How long one team's turn usually is, in a job that this many teams share. */
export function teamSeconds(team: Team | undefined, teamsOnJob: number): number {
  return searches(team) ? TYPICAL_SECONDS.searchingTeam : TYPICAL_SECONDS.team + TYPICAL_SECONDS.perTeamOnJob * Math.max(0, teamsOnJob - 1);
}

/** True when someone on the team can search the web, which is what makes its turn the longer kind. */
export function searches(team: Team | undefined): boolean {
  return team?.members.some((member) => member.searchesWeb) ?? false;
}

/**
 * A guess at how long a job will take, by the same reckoning as its cost and with the same
 * warning: it is what past runs took, with one model, and this one may differ.
 */
export function estimateSeconds({ company, steps, pictures = 0 }: Pick<EstimateOptions, 'company' | 'steps' | 'pictures'>, chosenByCoordinator = false): number {
  const teams = [...new Set(steps.map((step) => step.team))].map((id) => company.teams.find((team) => team.id === id));
  const working = teams.reduce((sum, team) => sum + teamSeconds(team, teams.length), 0);
  const makers = teams.some((team) => team?.members.some((member) => member.makesImages));
  const desk = coordinatorOf(company) ? TYPICAL_SECONDS.summary + (chosenByCoordinator ? TYPICAL_SECONDS.choosing : 0) : 0;
  return working + desk + (makers ? pictures * TYPICAL_SECONDS.picture : 0);
}

/**
 * The most capable of a provider's models whose estimate fits a limit, with a fifth of the
 * limit kept in hand because an estimate is not a promise. When none fits, the cheapest is
 * the answer: it is the one that gets furthest before the limit stops it.
 */
export function modelFor(limitUsd: number, options: Omit<EstimateOptions, 'model'>, provider: Provider = 'anthropic'): string {
  const models = modelsOf(provider);
  const fitting = models.filter((model) => estimateJob({ ...options, model: model.id }).usd <= limitUsd * 0.8);
  return (fitting.at(-1) ?? models[0])?.id ?? options.company.model;
}

/** True for a model a run may be given: one in the lists above, with a known price. */
export function isOffered(model: string): boolean {
  return isKnownModel(model) && modelsOf(providerOf(model)).some((offered) => offered.id === model);
}
