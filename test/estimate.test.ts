import { describe, expect, it } from 'vitest';
import gameStudio from '../examples/game-studio/company.ts';
import { MIN_JOB_USD, MODELS, OPENAI_MODELS, estimateJob, isOffered, modelFor, modelName, modelsOf } from '../src/cost/estimate.ts';
import { readRequest } from '../src/request/read.ts';

function stepsOf(request: string) {
  const reading = readRequest(request, gameStudio);
  if (!reading.ok) throw new Error(reading.problem);
  return reading.steps;
}

const everyTeam = stepsOf('Is a short puzzle game about a lighthouse worth making?');
const twoQuietTeams = stepsOf('Design describes the store page, then writing turns it into copy.');
const HAIKU = 'claude-haiku-5-5';

describe('the estimate of what a job will cost', () => {
  it('lands near what the recorded runs really cost with Haiku', () => {
    // Six teams with web search and one picture were recorded at $0.2271 and $0.2461.
    const full = estimateJob({ company: gameStudio, steps: everyTeam, model: HAIKU, pictures: 1, pictureUsd: 0.1 });
    expect(full.usd).toBeGreaterThan(0.2);
    expect(full.usd).toBeLessThan(0.28);
    // Design and writing with one picture were recorded at $0.1049.
    const small = estimateJob({ company: gameStudio, steps: twoQuietTeams, model: HAIKU, pictures: 1, pictureUsd: 0.1 });
    expect(small.usd).toBeGreaterThan(0.1);
    expect(small.usd).toBeLessThan(0.13);
  });

  it('is the sum of its parts, and counts searches only for a team that can search', () => {
    const full = estimateJob({ company: gameStudio, steps: everyTeam, model: HAIKU, pictures: 2, pictureUsd: 0.1 });
    expect(full.usd).toBeCloseTo(full.model + full.searches + full.pictures, 10);
    expect(full.searches).toBeCloseTo(0.08, 10);
    expect(full.pictures).toBeCloseTo(0.2, 10);
    expect(estimateJob({ company: gameStudio, steps: twoQuietTeams, model: HAIKU }).searches).toBe(0);
  });

  it('counts no pictures when no team on the request makes them', () => {
    const steps = stepsOf('Research looks into pricing, then strategy makes the call.');
    expect(estimateJob({ company: gameStudio, steps, model: HAIKU, pictures: 3, pictureUsd: 0.1 }).pictures).toBe(0);
  });

  it('costs more with each model up the list', () => {
    const costs = MODELS.map((model) => estimateJob({ company: gameStudio, steps: everyTeam, model: model.id }).usd);
    expect(costs).toEqual([...costs].sort((a, b) => a - b));
    expect(new Set(costs).size).toBe(MODELS.length);
  });

  it('uses the company\'s own model when none is named', () => {
    expect(estimateJob({ company: gameStudio, steps: everyTeam }).usd).toBe(estimateJob({ company: gameStudio, steps: everyTeam, model: gameStudio.model }).usd);
  });
});

describe('the model picked to fit a limit', () => {
  it('is the cheapest at the default limit and a more capable one as the limit rises', () => {
    expect(modelFor(0.25, { company: gameStudio, steps: everyTeam })).toBe(HAIKU);
    expect(modelFor(2, { company: gameStudio, steps: everyTeam })).toBe('claude-sonnet-5-5');
    expect(modelFor(5, { company: gameStudio, steps: twoQuietTeams })).toBe('claude-fable-5-2');
  });

  it('is still the cheapest when nothing fits, since that one gets furthest', () => {
    expect(modelFor(MIN_JOB_USD, { company: gameStudio, steps: everyTeam })).toBe(HAIKU);
  });

  it('keeps a fifth of the limit in hand', () => {
    const steps = twoQuietTeams;
    const sonnet = estimateJob({ company: gameStudio, steps, model: 'claude-sonnet-5-5' }).usd;
    // A limit just above the estimate is not enough room to choose that model.
    expect(modelFor(sonnet * 1.1, { company: gameStudio, steps })).toBe(HAIKU);
    expect(modelFor(sonnet * 1.3, { company: gameStudio, steps })).toBe('claude-sonnet-5-5');
  });

  it('offers only models it can price', () => {
    expect(MODELS.every((model) => isOffered(model.id))).toBe(true);
    expect(OPENAI_MODELS.every((model) => isOffered(model.id))).toBe(true);
    expect(isOffered('some-other-model')).toBe(false);
    expect(isOffered('gpt-with-no-price')).toBe(false);
  });

  it("keeps each maker's models apart, cheapest first, and picks within the one asked for", () => {
    expect(modelsOf('anthropic')).toBe(MODELS);
    expect(modelsOf('openai')).toBe(OPENAI_MODELS);
    const costs = OPENAI_MODELS.map((model) => estimateJob({ company: gameStudio, steps: everyTeam, model: model.id }).usd);
    expect(costs).toEqual([...costs].sort((a, b) => a - b));

    // The smallest limit gets the cheapest, and a generous one the most capable, of that maker's.
    expect(modelFor(MIN_JOB_USD, { company: gameStudio, steps: everyTeam }, 'openai')).toBe('gpt-6-luna');
    expect(modelFor(1000, { company: gameStudio, steps: everyTeam }, 'openai')).toBe('gpt-6.3-astra');
    expect(modelFor(1000, { company: gameStudio, steps: everyTeam })).toBe('claude-fable-5-2');
  });

  it('names a model as a person would, and falls back to its id', () => {
    expect(modelName('claude-sonnet-5-5')).toBe('Claude Sonnet 5.5');
    expect(modelName('gpt-6.2-sol')).toBe('GPT-6.2 Sol');
    expect(modelName('gpt-something-new')).toBe('gpt-something-new');
  });
});
