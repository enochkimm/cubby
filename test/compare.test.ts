import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import gameStudio from '../examples/game-studio/company.ts';
import { script } from '../examples/game-studio/demo.ts';
import { comparison } from '../examples/game-studio/requests.ts';
import { groupsOf } from '../site/src/groups.ts';
import { MODELS, estimateJob, modelName } from '../src/cost/estimate.ts';
import { scriptedModel } from '../src/model/scripted.ts';
import { capFor, shortName } from '../src/record/compare.ts';
import { listed } from '../src/record/listed.ts';
import { recordReal } from '../src/record/site-runs.ts';
import type { RunSummary } from '../src/recording.ts';
import { readRequest } from '../src/request/read.ts';

describe('the most one run of a comparison may spend', () => {
  it('is twice the usual cost when the limit has room', () => {
    expect(capFor(0.316, 10)).toBe(0.64);
    expect(capFor(1.264, 10)).toBe(2.53);
  });

  it('is never under the least a job can be given', () => {
    expect(capFor(0.016, 10)).toBe(0.05);
  });

  it('is what is left of the limit when that is less, rounded down so the limit holds', () => {
    expect(capFor(1.264, 2.037)).toBe(2.03);
  });

  it('is nothing when what is left would not cover the usual cost', () => {
    expect(capFor(1.264, 1.2)).toBeNull();
    expect(capFor(0.016, 0.04)).toBeNull();
  });

  it('names a model as a person would, and falls back to its id', () => {
    expect(modelName('claude-fable-5-2')).toBe('Claude Fable 5.2');
    expect(modelName('some-other-model')).toBe('some-other-model');
  });

  it('files a model under its name without the maker', () => {
    expect(shortName('claude-opus-5-5')).toBe('opus-5-5');
  });
});

describe('the comparison request', () => {
  const reading = readRequest(comparison.request, gameStudio);

  it('names two teams that neither search nor make pictures', () => {
    expect(reading.ok && reading.route).toBe('named');
    const teams = reading.ok ? reading.steps.map((step) => gameStudio.teams.find((team) => team.id === step.team)) : [];
    expect(teams.map((team) => team?.id)).toEqual(['strategy', 'writing']);
    expect(teams.some((team) => team?.members.some((member) => member.searchesWeb || member.makesImages))).toBe(false);
  });

  it('usually costs under three dollars across every model', () => {
    const steps = reading.ok ? reading.steps : [];
    const usual = MODELS.reduce((sum, model) => sum + estimateJob({ company: gameStudio, steps, model: model.id }).usd, 0);
    expect(usual).toBeGreaterThan(1.5);
    expect(usual).toBeLessThan(3);
  });
});

describe('recording a run as another model', () => {
  const folders: string[] = [];
  afterEach(() => {
    for (const folder of folders.splice(0)) fs.rmSync(folder, { recursive: true, force: true });
  });

  it('runs a copy of the company with that model and limit, and marks the recording as one of a series', async () => {
    const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'cubby-compare-'));
    folders.push(workspace);
    const series = 'game-studio--launch-week';
    const recording = await recordReal({
      example: 'game-studio',
      company: { ...gameStudio, model: 'claude-opus-5-5', budget: { ...gameStudio.budget, perJobUsd: 1.27 } },
      summary: { id: 'game-studio--launch-week--opus-5-5', label: comparison.label, request: comparison.request, series },
      approvedBy: 'a test',
      model: scriptedModel(script),
      workspace,
    });
    expect(recording.job.status).toBe('done');
    expect(recording.summary.source).toMatchObject({ kind: 'model', model: 'claude-opus-5-5' });
    expect(recording.summary.series).toBe(series);
    expect(recording.company.budget.perJobUsd).toBe(1.27);
    expect(new Set(recording.events.flatMap((event) => (event.type === 'step-started' ? [event.team] : [])))).toEqual(new Set(['strategy', 'writing']));
    // Priced as the model it ran as: the same words cost far more than they would with Haiku.
    expect(listed(recording).usd).toBe(recording.job.usd);
    expect(recording.job.usd).toBeGreaterThan(0.05);
    // The company's own file is untouched.
    expect(gameStudio.model).toBe('claude-haiku-5-5');
  });
});

describe('grouping runs for a visitor to choose from', () => {
  const run = (id: string, more: Partial<RunSummary> = {}): RunSummary => ({ id, company: 'game-studio', companyName: 'Quiet Kettle Games', label: id, request: 'r', source: { kind: 'scripted' }, ...more });
  const series = 'game-studio--launch-week';
  const groups = groupsOf([
    run('mail', { companyIs: 'A small studio' }),
    run('fable', { series, label: 'What should launch week lead with?', usd: 1.2 }),
    run('haiku', { series, label: 'What should launch week lead with?', usd: 0.02 }),
    run('demo'),
    run('newsletter', { company: 'marketing-studio', companyName: 'Slow Tuesday Studio' }),
  ]);

  it('groups by company and nothing else', () => {
    expect(groups.map((group) => group.title)).toEqual(['Quiet Kettle Games', 'Slow Tuesday Studio']);
    expect(groups[0]?.about).toBe('A small studio');
  });

  it('offers a request run on several models once, in its company, cheapest model first', () => {
    expect(groups[0]?.choices).toEqual([
      { kind: 'models', series, label: 'What should launch week lead with?', runs: [expect.objectContaining({ id: 'haiku' }), expect.objectContaining({ id: 'fable' })] },
    ]);
  });

  it('offers a scripted demo only for a company with no run a model wrote', () => {
    // 'mail' and 'demo' above are both scripted, and the model runs beside them are real.
    expect(groups[0]?.choices.some((choice) => choice.kind === 'run')).toBe(false);
    expect(groups[1]?.choices).toEqual([{ kind: 'run', run: expect.objectContaining({ id: 'newsletter' }) }]);
  });
});

describe('the line shown beside an example', () => {
  it('is in the recording word for word, so the list cannot say what the run did not', async () => {
    const { requests: studio } = await import('../examples/marketing-studio/requests.ts');
    const { requests: games } = await import('../examples/game-studio/requests.ts');
    const picked = [...games.map((preset) => ({ file: `game-studio--${preset.id}`, quote: preset.quote })), ...studio.map((preset) => ({ file: `marketing-studio--${preset.id}`, quote: preset.quote }))];
    expect(picked.length).toBeGreaterThan(0);
    for (const { file, quote } of picked) {
      const recording = JSON.parse(fs.readFileSync(new URL(`../site/public/runs/${file}.json`, import.meta.url), 'utf8')) as { work: { markdown: string }[] };
      // Bold marks are formatting. Nothing else is set aside.
      expect(recording.work.some((piece) => piece.markdown.replaceAll('**', '').includes(quote)), `${file}: "${quote}"`).toBe(true);
    }
  });
});
