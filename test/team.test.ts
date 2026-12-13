import { describe, expect, it } from 'vitest';
import type { TeamEvent } from '../src/events.ts';
import type { ModelCall } from '../src/model/types.ts';
import { parseAssignments, parseReview, titleOf } from '../src/team/parse.ts';
import { runTeam } from '../src/team/run.ts';
import { SOURCES, fakeModel, spoken, tinyCompany } from './helpers.ts';

const brief = { request: 'Research looks into kettles.', task: 'looks into kettles' };

async function run(reply?: (call: ModelCall) => string | undefined, company = tinyCompany()) {
  const model = fakeModel(reply);
  const events: TeamEvent[] = [];
  const team = company.teams[0];
  if (!team) throw new Error('unreachable');
  const result = await runTeam({ company, team, brief, call: (call) => model.complete(call), notify: (e) => events.push(e) });
  return { result, model, events };
}

describe('a team run', () => {
  it('goes lead, teammate, lead, checker, and stops there when the checker approves', async () => {
    const { result, model } = await run();
    expect(spoken(model)).toEqual(['Ada:plan', 'Ben:part', 'Ada:draft', 'Cy:review']);
    expect(result.text).toContain('Draft by Ada');
    expect(result).toMatchObject({ title: 'Draft by Ada', lead: 'Ada', checker: 'Cy', violations: [] });
  });

  it('sends the draft back to the lead when the checker asks for changes', async () => {
    const { result, model } = await run((call) => (call.who.phase === 'review' ? 'VERDICT: revise\n1. Shorter.' : undefined));
    expect(spoken(model)).toEqual(['Ada:plan', 'Ben:part', 'Ada:draft', 'Cy:review', 'Ada:revise']);
    expect(model.calls.at(-1)?.prompt).toContain('1. Shorter.');
    expect(result.text).toContain('Revised by Ada');
  });

  it("gives each teammate the lead's instruction and gives the lead their pieces", async () => {
    const { model } = await run();
    expect(model.calls[1]?.prompt).toContain('do the digging');
    expect(model.calls[2]?.prompt).toContain("Ben's piece.");
  });

  it('puts the house rules in every prompt', async () => {
    const company = tinyCompany({ rules: [{ kind: 'banned-words', words: ['kettle-tastic'], why: 'Too silly.' }] });
    const { model } = await run(undefined, company);
    for (const call of model.calls) expect(call.system).toContain('kettle-tastic');
  });

  it('sends a draft that breaks a rule back to the lead even when the checker approves it', async () => {
    const company = tinyCompany({ rules: [{ kind: 'banned-words', words: ['addictive'], why: 'We do not oversell.' }] });
    const { result, model, events } = await run((call) => (call.who.phase === 'draft' ? '# Kettles\n\nAn addictive read.' : undefined), company);

    expect(spoken(model).at(-1)).toBe('Ada:revise');
    expect(model.calls.at(-1)?.prompt).toContain('"addictive"');
    expect(events).toContainEqual(expect.objectContaining({ type: 'rule-broken', stage: 'draft' }));
    expect(result.violations).toEqual([]);
  });

  it('reports the rules a revision still breaks, and revises only once', async () => {
    const company = tinyCompany({ rules: [{ kind: 'banned-words', words: ['addictive'], why: 'We do not oversell.' }] });
    const stubborn = (call: ModelCall) => (call.who.phase === 'draft' || call.who.phase === 'revise' ? `# Kettles\n\nStill addictive. ${SOURCES}` : undefined);
    const { result, model, events } = await run(stubborn, company);

    expect(spoken(model).filter((s) => s === 'Ada:revise')).toHaveLength(1);
    expect(result.violations).toHaveLength(1);
    expect(events).toContainEqual(expect.objectContaining({ type: 'rule-broken', stage: 'final' }));
  });

  it('fails loudly on an empty reply', async () => {
    await expect(run((call) => (call.who.phase === 'draft' ? '   ' : undefined))).rejects.toThrow('empty reply');
  });
});

describe('teams of other sizes', () => {
  const sized = (count: number) => {
    const base = tinyCompany();
    const [research, design] = base.teams;
    if (!research || !design) throw new Error('unreachable');
    return tinyCompany({ teams: [{ ...research, members: research.members.slice(0, count) }, design] });
  };

  it('has a team of two draft and review, with no split', async () => {
    const { result, model } = await run(undefined, sized(2));
    expect(spoken(model)).toEqual(['Ada:draft', 'Ben:review']);
    expect(result).toMatchObject({ lead: 'Ada', checker: 'Ben' });
  });

  it('has a team of one draft alone, and revise only when a house rule is broken', async () => {
    const alone = await run(undefined, sized(1));
    expect(spoken(alone.model)).toEqual(['Ada:draft']);
    expect(alone.result).toMatchObject({ lead: 'Ada', checker: 'Ada' });

    const broken = await run((call) => (call.who.phase === 'draft' ? '# Kettles\n\nNo links.' : undefined), sized(1));
    expect(spoken(broken.model)).toEqual(['Ada:draft', 'Ada:revise']);
    expect(broken.result.violations).toEqual([]);
  });

  it('gives every teammate on a larger team a piece, and the last member the review', async () => {
    const base = tinyCompany();
    const [research, design] = base.teams;
    if (!research || !design) throw new Error('unreachable');
    const four = { ...research, members: [...research.members.slice(0, 2), { name: 'Bo', title: 'Counter', personality: 'Numerate.' }, ...research.members.slice(2)] };
    const { model } = await run((call) => (call.who.phase === 'plan' ? 'Ben: dig\nBo: count' : undefined), tinyCompany({ teams: [four, design] }));
    expect(spoken(model)).toEqual(['Ada:plan', 'Ben:part', 'Bo:part', 'Ada:draft', 'Cy:review']);
  });

  it('tells each member their title, their personality and their place on the team', async () => {
    const { model } = await run();
    expect(model.calls[0]?.system).toContain('You are Ada, Lead on the Research team at Tiny Co. You lead the team.');
    expect(model.calls[1]?.system).toContain('How you write: Thorough.');
    expect(model.calls[3]?.system).toContain("You are the team's checker.");
  });
});

describe('reading what a model wrote', () => {
  const teammates = [
    { name: 'Ben', title: 'Digger', personality: 'Thorough.' },
    { name: 'Jean-Luc', title: 'Charts', personality: 'Neat.' },
  ];

  it('reads "Name: task" lines, with or without list markers and bold', () => {
    expect(parseAssignments('Here is the split:\n- **Ben**: dig\n2. Jean-Luc — chart it', teammates)).toEqual([
      { member: 'Ben', task: 'dig' },
      { member: 'Jean-Luc', task: 'chart it' },
    ]);
  });

  it('ignores lines about people who are not teammates', () => {
    // Zed is not on the team. Jean-Luc is, and has no line, so he gets the general instruction.
    expect(parseAssignments('Zed: do everything\nBen: dig', teammates)).toEqual([
      { member: 'Ben', task: 'dig' },
      { member: 'Jean-Luc', task: expect.stringContaining('best fits your focus') as string },
    ]);
  });

  it('gives everyone a general instruction when the split cannot be read', () => {
    const assignments = parseAssignments('I think we should all pitch in.', teammates);
    expect(assignments.map((a) => a.member)).toEqual(['Ben', 'Jean-Luc']);
  });

  it('reads the verdict and keeps the notes', () => {
    expect(parseReview('VERDICT: approve\nGood.')).toEqual({ verdict: 'approve', notes: 'Good.' });
    expect(parseReview('**Verdict:** revise\n1. Shorter.')).toEqual({ verdict: 'revise', notes: '1. Shorter.' });
  });

  it('treats a review with no verdict as a request for changes', () => {
    expect(parseReview('Looks fine to me overall.')).toEqual({ verdict: 'revise', notes: 'Looks fine to me overall.' });
  });

  it('takes the title from the first heading, or from the task', () => {
    expect(titleOf('Intro\n# Kettles compared\nBody', 'compare kettles')).toBe('Kettles compared');
    expect(titleOf('No heading here.', 'compare three kettles')).toBe('Compare three kettles');
  });
});
