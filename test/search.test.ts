import { describe, expect, it } from 'vitest';
import { applyEvent, initialState } from '../site/src/replay/state.ts';
import { CostLog } from '../src/cost/log.ts';
import { meter } from '../src/cost/meter.ts';
import type { MeteredCall } from '../src/cost/meter.ts';
import { SEARCH_INPUT_TOKENS, SEARCH_USD, costUsd } from '../src/cost/prices.ts';
import type { TeamEvent } from '../src/events.ts';
import { runJob } from '../src/job/run.ts';
import { anthropicModel } from '../src/model/anthropic.ts';
import type { MessagesClient } from '../src/model/anthropic.ts';
import { withSecondTry } from '../src/model/room.ts';
import type { Model, ModelCall, ModelReply } from '../src/model/types.ts';
import { readRequest } from '../src/request/read.ts';
import { checkRules } from '../src/rules/check.ts';
import { SEARCHES_PER_CALL, SEARCHES_PER_JOB, SearchLedger } from '../src/search/ledger.ts';
import type { Search } from '../src/search/ledger.ts';
import { memoryStore } from '../src/store/memory.ts';
import { OUTPUT_ALLOWANCE, runTeam } from '../src/team/run.ts';
import { fakeModel, tinyCompany } from './helpers.ts';

const KETTLES = 'https://kettles.example/guide';
const TEAPOTS = 'https://teapots.example/history';

const found = (...urls: string[]): Search => ({ query: 'kettles', found: urls.map((url) => ({ url, title: 'A page' })) });

describe("a job's searches", () => {
  it('allows a few for each reply until the limit for the job is used up', () => {
    const ledger = new SearchLedger();
    expect(ledger.allow()).toBe(SEARCHES_PER_CALL);
    ledger.record([], SEARCHES_PER_JOB - 1);
    expect(ledger.allow()).toBe(1);
    ledger.record([], 1);
    expect(ledger.allow()).toBe(0);
    expect(ledger.made()).toBe(SEARCHES_PER_JOB);
  });

  it('knows the pages its searches returned, however the link is written afterwards', () => {
    const ledger = new SearchLedger();
    ledger.record([found(KETTLES)], 1);
    expect(ledger.knows('https://Kettles.example/guide/')).toBe(true);
    expect(ledger.knows(`${KETTLES}.`)).toBe(true);
    expect(ledger.knows('http://kettles.example/guide')).toBe(true);
    expect(ledger.knows(TEAPOTS)).toBe(false);
    expect(ledger.sources()).toEqual([{ url: KETTLES, title: 'A page' }]);
  });
});

describe('the rule that research needs sources, when the team could search', () => {
  const rules = [{ kind: 'required-sources' as const, atLeast: 2, why: 'A reader must be able to check it.' }];
  const ledger = new SearchLedger();
  ledger.record([found(KETTLES, TEAPOTS)], 1);

  it('passes work whose links were all returned by a search', () => {
    expect(checkRules(`Kettles boil (${KETTLES}). Teapots pour (${TEAPOTS}).`, 'research', rules, ledger)).toEqual([]);
  });

  it('passes a found page cited once as http and once as https', () => {
    const text = `Kettles boil (${KETTLES}), as the same guide says (${KETTLES.replace('https:', 'http:')}). Teapots pour (${TEAPOTS}).`;
    expect(checkRules(text, 'research', rules, ledger)).toEqual([]);
  });

  it('rejects a link no search returned, and does not count it as a source', () => {
    const violations = checkRules(`Kettles boil (${KETTLES}). Urns hold more (https://made-up.example/urns).`, 'research', rules, ledger);
    expect(violations.map((v) => v.message)).toEqual([expect.stringContaining('https://made-up.example/urns'), expect.stringContaining('Has 1 source link from its searches and needs at least 2')]);
  });

  it('only counts links when the team could not search, as before', () => {
    expect(checkRules('See https://made-up.example/a and https://made-up.example/b.', 'research', rules)).toEqual([]);
  });
});

/** A stand-in for the SDK client that answers with each message in turn and records what it was sent. */
function fakeClient(...messages: object[]): { client: MessagesClient; sent: Record<string, unknown>[] } {
  const sent: Record<string, unknown>[] = [];
  const client = {
    messages: {
      create: (body: Record<string, unknown>) => {
        sent.push(body);
        return Promise.resolve(messages[sent.length - 1]);
      },
      countTokens: () => Promise.resolve({ input_tokens: 321 }),
    },
  } as unknown as MessagesClient;
  return { client, sent };
}

const call: ModelCall = {
  model: 'claude-haiku-5-5',
  system: 'You are Ben.',
  prompt: 'Look into kettles.',
  maxOutputTokens: 3000,
  who: { team: 'research', member: 'Ben', phase: 'part' },
  search: { maxUses: 2 },
};

/** The same call without leave to search. */
const plain: ModelCall = { model: call.model, system: call.system, prompt: call.prompt, maxOutputTokens: call.maxOutputTokens, who: call.who };

const searchedReply = {
  content: [
    { type: 'text', text: 'I will look up kettles.' },
    { type: 'server_tool_use', id: 'srv_1', name: 'web_search', input: { query: 'how fast do kettles boil' } },
    { type: 'web_search_tool_result', tool_use_id: 'srv_1', content: [{ type: 'web_search_result', url: KETTLES, title: 'The [Kettle] Guide', encrypted_content: 'x', page_age: null }] },
    { type: 'server_tool_use', id: 'srv_2', name: 'web_search', input: { query: 'kettle sales' } },
    { type: 'web_search_tool_result', tool_use_id: 'srv_2', content: { type: 'web_search_tool_result_error', error_code: 'too_many_requests' } },
    { type: 'text', text: 'From what I found: ' },
    { type: 'text', text: 'a kettle boils a litre in about three minutes', citations: [{ type: 'web_search_result_location', url: KETTLES, title: 'The [Kettle] Guide', cited_text: '…', encrypted_index: 'y' }] },
    { type: 'text', text: '. I could not find sales figures.' },
  ],
  stop_reason: 'end_turn',
  usage: { input_tokens: 9000, output_tokens: 400, server_tool_use: { web_search_requests: 1 } },
};

describe('the Anthropic model, searching', () => {
  it('asks for the search tool with the limit it was given, and only when a call allows searching', async () => {
    const { client, sent } = fakeClient(searchedReply, searchedReply);
    await anthropicModel(client).complete(call);
    expect(sent[0]).toMatchObject({ tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 2 }], max_tokens: 3000 });

    await anthropicModel(client).complete(plain);
    expect(sent[1]).not.toHaveProperty('tools');
  });

  it('takes the answer from after the last search, and links each claim to the page it came from, by its site name', async () => {
    const { client } = fakeClient(searchedReply);
    const reply = await anthropicModel(client).complete(call);
    expect(reply.text).toBe(`From what I found: a kettle boils a litre in about three minutes ([kettles.example](${KETTLES})). I could not find sales figures.`);
  });

  it('reports each search with what it returned, and how many were charged for', async () => {
    const { client } = fakeClient(searchedReply);
    const reply = await anthropicModel(client).complete(call);
    expect(reply.searches).toEqual([
      { query: 'how fast do kettles boil', found: [{ url: KETTLES, title: 'The [Kettle] Guide' }] },
      { query: 'kettle sales', found: [], failed: 'too_many_requests' },
    ]);
    expect(reply).toMatchObject({ searchesCharged: 1, inputTokens: 9000, outputTokens: 400, cutShort: false });
  });

  it('sends a reply that was handed back part-way to be finished, and adds up what both parts cost', async () => {
    const paused = { content: searchedReply.content.slice(0, 3), stop_reason: 'pause_turn', usage: { input_tokens: 5000, output_tokens: 100, server_tool_use: { web_search_requests: 1 } } };
    const rest = { content: [{ type: 'text', text: 'Kettles boil.' }], stop_reason: 'end_turn', usage: { input_tokens: 6000, output_tokens: 50 } };
    const { client, sent } = fakeClient(paused, rest);

    const reply = await anthropicModel(client).complete(call);

    expect(sent[1]).toMatchObject({ max_tokens: 2900, messages: [{ role: 'user' }, { role: 'assistant', content: paused.content }] });
    expect(reply).toMatchObject({ text: 'Kettles boil.', inputTokens: 11_000, outputTokens: 150, searchesCharged: 1, cutShort: false });
  });
});

describe('what a search costs', () => {
  const now = () => new Date('2026-03-15T12:00:00Z');
  const searching = (reply: Partial<ModelReply>): Model => ({
    billing: 'real',
    searches: true,
    countInputTokens: () => Promise.resolve(1000),
    complete: () => Promise.resolve({ text: 'ok', inputTokens: 20_000, outputTokens: 500, ...reply }),
  });

  it('adds the fee for each search charged to the cost of the call, and logs how many', async () => {
    const log = new CostLog(memoryStore());
    const metered = meter({ model: searching({ searchesCharged: 2 }), budget: { perJobUsd: 1, perMonthUsd: 5 }, log, job: 'job-1', now });
    await metered(call);
    expect(log.entries()[0]).toMatchObject({ searches: 2, usd: costUsd(call.model, 20_000, 500) + 2 * SEARCH_USD });
  });

  it('prices a call before it is made as if every search allowed were used', async () => {
    const withoutSearch = costUsd(call.model, 1000, call.maxOutputTokens);
    const withSearch = costUsd(call.model, 1000 + 2 * SEARCH_INPUT_TOKENS, call.maxOutputTokens) + 2 * SEARCH_USD;
    const between = (withoutSearch + withSearch) / 2;

    const metered = meter({ model: searching({}), budget: { perJobUsd: between, perMonthUsd: 5 }, log: new CostLog(memoryStore()), job: 'job-1', now });
    await expect(metered(call)).rejects.toMatchObject({ name: 'BudgetStop', cap: 'job' });
    await expect(metered(plain)).resolves.toMatchObject({ text: 'ok' });
  });

  it('keeps the searches of a first try that ran out of room', async () => {
    const replies: ModelReply[] = [
      { text: '', inputTokens: 1, outputTokens: 1, cutShort: true, searches: [found(KETTLES)], searchesCharged: 1 },
      { text: 'Done.', inputTokens: 1, outputTokens: 1, searches: [found(TEAPOTS)], searchesCharged: 2 },
    ];
    const metered: MeteredCall = () => Promise.resolve(replies.shift() as ModelReply);
    const reply = await withSecondTry(metered)(call);
    expect(reply).toMatchObject({ text: 'Done.', searchesCharged: 3 });
    expect(reply.searches?.flatMap((s) => s.found.map((page) => page.url))).toEqual([KETTLES, TEAPOTS]);
  });
});

describe('a team with a member who searches', () => {
  const brief = { request: 'Research looks into kettles.', task: 'looks into kettles' };
  // The standard rules, which every company starts with, ask research for two sources.
  const CITED = `# Kettles\n\nThey boil (${KETTLES}) and pour into teapots (${TEAPOTS}).`;

  /** Research, with Ben the only one who may search. He finds two pages; the lead's draft is given by the test. */
  async function run(draft: string, ledger: SearchLedger | undefined = new SearchLedger()) {
    const base = tinyCompany();
    const research = base.teams[0];
    if (!research) throw new Error('unreachable');
    const team = { ...research, members: research.members.map((member) => (member.name === 'Ben' ? { ...member, searchesWeb: true } : member)) };
    const calls: ModelCall[] = [];
    const events: TeamEvent[] = [];
    const metered: MeteredCall = (request) => {
      calls.push(request);
      const { phase } = request.who;
      const text = phase === 'plan' ? 'Ben: do the digging' : phase === 'part' ? `Kettles boil ([Guide](${KETTLES})).` : phase === 'review' ? 'VERDICT: approve' : draft;
      return Promise.resolve({ text, inputTokens: 10, outputTokens: 10, ...(request.search ? { searches: [found(KETTLES, TEAPOTS)], searchesCharged: 1 } : {}) });
    };
    const result = await runTeam({ company: base, team, brief, call: metered, notify: (event) => events.push(event), ...(ledger ? { search: ledger } : {}) });
    return { result, calls, events, ledger };
  }

  const said = (calls: ModelCall[], phase: string) => calls.find((c) => c.who.phase === phase);

  /** The company and its research team, with everyone on it allowed to search. */
  function everyoneSearches() {
    const base = tinyCompany();
    const research = base.teams[0];
    if (!research) throw new Error('unreachable');
    return { base, team: { ...research, members: research.members.map((member) => ({ ...member, searchesWeb: true })) } };
  }

  it('lets only that member search, and only while writing their piece', async () => {
    const { calls } = await run(CITED);
    expect(calls.filter((c) => c.search).map((c) => `${c.who.member}:${c.who.phase}`)).toEqual(['Ben:part']);
    expect(said(calls, 'part')?.search).toEqual({ maxUses: SEARCHES_PER_CALL });
    // Twice the usual room for a piece, since the reply has what it found to think over.
    expect(said(calls, 'part')?.maxOutputTokens).toBe(2 * (said(calls, 'draft')?.maxOutputTokens ?? 0) * (OUTPUT_ALLOWANCE.part / OUTPUT_ALLOWANCE.draft));
    expect(said(calls, 'part')?.prompt).toContain('You can search the web');
    expect(said(calls, 'plan')?.prompt).not.toContain('You can search the web');
  });

  it('says what was searched for, counts it against the job, and tells the lead to keep the links', async () => {
    const { events, ledger, calls } = await run(CITED);
    expect(events).toContainEqual({ type: 'searched', member: 'Ben', queries: ['kettles'], found: 2 });
    expect(ledger?.made()).toBe(1);
    expect(said(calls, 'draft')?.prompt).toContain('add no link that is not already there');
  });

  it('accepts finished work that cites what was found', async () => {
    const { result } = await run(CITED);
    expect(result.violations).toEqual([]);
  });

  it('sends back, and then blocks, work that cites a page nobody found', async () => {
    const { result, calls } = await run(`${CITED} They whistle (https://made-up.example/whistle).`);
    expect(calls.at(-1)?.who.phase).toBe('revise');
    expect(calls.at(-1)?.prompt).toContain('that no search in this job returned');
    expect(result.violations[0]?.message).toContain('https://made-up.example/whistle');
  });

  it('accepts a link the team was given in the request, which it did not make up', async () => {
    const { base, team } = everyoneSearches();
    const metered: MeteredCall = (request) => {
      const { phase } = request.who;
      const text = phase === 'plan' ? 'Ben: do the digging' : phase === 'review' ? 'VERDICT: approve' : '# Kettles\n\nAs the owner says (https://owner.example/notes) and shows (https://owner.example/figures).';
      return Promise.resolve({ text, inputTokens: 10, outputTokens: 10 });
    };
    const result = await runTeam({ company: base, team, brief: { ...brief, request: 'Research reads https://owner.example/notes and https://owner.example/figures, and reports.' }, call: metered, notify: () => undefined, search: new SearchLedger() });
    expect(result.violations).toEqual([]);
  });

  it('gives nobody a search once the limit for the job is used up', async () => {
    const spent = new SearchLedger();
    spent.record([found(KETTLES)], SEARCHES_PER_JOB);
    const { calls } = await run(CITED, spent);
    expect(calls.some((c) => c.search)).toBe(false);
  });

  it('searches nothing and only counts links when the model cannot search', async () => {
    const { base, team } = everyoneSearches();
    const calls: ModelCall[] = [];
    const metered: MeteredCall = (request) => {
      calls.push(request);
      const { phase } = request.who;
      return Promise.resolve({ text: phase === 'plan' ? 'Ben: do the digging' : phase === 'review' ? 'VERDICT: approve' : '# Kettles\n\nSee https://made-up.example/a and https://made-up.example/b.', inputTokens: 10, outputTokens: 10 });
    };
    const result = await runTeam({ company: base, team, brief, call: metered, notify: () => undefined });
    expect(calls.some((c) => c.search)).toBe(false);
    expect(result.violations).toEqual([]);
  });
});

describe('a whole job with a model that can search', () => {
  it('gives the job one ledger, shows the search as an event, and charges for it in the log', async () => {
    const base = tinyCompany();
    const company = { ...base, teams: base.teams.map((team) => (team.id === 'research' ? { ...team, members: team.members.map((member) => ({ ...member, searchesWeb: member.name === 'Ben' })) } : team)) };
    const request = 'Research looks into kettles.';
    const reading = readRequest(request, company);
    if (!reading.ok) throw new Error(reading.problem);

    const plain = fakeModel((call) => (call.who.phase === 'draft' ? `# Kettles\n\nThey boil (${KETTLES}) and pour (${TEAPOTS}).` : undefined));
    const model: Model = {
      ...plain,
      searches: true,
      complete: async (call) => ({ ...(await plain.complete(call)), ...(call.search ? { searches: [found(KETTLES, TEAPOTS)], searchesCharged: 2 } : {}) }),
    };
    const store = memoryStore();
    const events: string[] = [];
    const record = await runJob({ company, request, steps: reading.steps, model, store, onEvent: (event) => events.push(event.type) });

    expect(record.status).toBe('done');
    expect(events).toContain('searched');
    expect(store.costs().filter((cost) => cost.searches)).toMatchObject([{ member: 'Ben', phase: 'part', searches: 2 }]);
  });

  it('leaves a job alone when the model cannot search, whoever is marked as searching', async () => {
    const base = tinyCompany();
    const company = { ...base, teams: base.teams.map((team) => ({ ...team, members: team.members.map((member) => ({ ...member, searchesWeb: true })) })) };
    const request = 'Research looks into kettles.';
    const reading = readRequest(request, company);
    if (!reading.ok) throw new Error(reading.problem);
    const model = fakeModel();
    const record = await runJob({ company, request, steps: reading.steps, model, store: memoryStore() });
    expect(record.status).toBe('done');
    expect(model.calls.some((call) => call.search)).toBe(false);
  });
});

describe('the website, replaying a search', () => {
  it('lists it in the activity with what was searched for', () => {
    const state = applyEvent(initialState, { type: 'searched', step: 1, team: 'research', member: 'Ben', queries: ['how fast do kettles boil', 'kettle sales'], found: 9, at: '2026-03-15T12:00:00Z' });
    expect(state.feed.at(-1)).toMatchObject({ team: 'research', who: 'Ben', text: 'searched the web 2 times and was shown 9 pages', excerpt: '“how fast do kettles boil”, “kettle sales”' });
  });
});
