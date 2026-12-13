import OpenAI from 'openai';
import type { Search } from '../search/ledger.ts';
import type { Model, ModelCall, ModelReply } from './types.ts';

type Response = OpenAI.Responses.Response;
type CreateBody = OpenAI.Responses.ResponseCreateParamsNonStreaming;
type CountBody = OpenAI.Responses.InputTokenCountParams;

/** The two API methods this file uses. Tests pass a stand-in with the same shape. */
export interface ResponsesClient {
  create(body: CreateBody): Promise<Response>;
  countInputTokens(body: CountBody): Promise<{ input_tokens: number }>;
}

/** The SDK reads the key from the OPENAI_API_KEY environment variable; it is never passed around or logged here. */
function sdkClient(): ResponsesClient {
  const sdk = new OpenAI();
  return { create: (body) => sdk.responses.create(body), countInputTokens: (body) => sdk.responses.inputTokens.count(body) };
}

/**
 * OpenAI's models, through its Responses API.
 *
 * It answers the same three questions the Anthropic file does: how big is this call, what
 * is the reply, and what did the reply search for. Where the two APIs differ, this file
 * leans the way that keeps the cost caps true:
 *
 * - These models think before they write, and the thinking is paid for as output and spent
 *   from the same allowance as the text. Effort is set low so the allowance mostly goes on
 *   the answer, and a reply that runs out is reported as cut short, as it is for Claude.
 * - A search, and each page the model then opens, is one tool call. `max_tool_calls` holds
 *   the reply to the number of searches the job allows, and every call that completes is
 *   counted as a search paid for. The price list charges by the call and does not say
 *   whether opening a page is one, so counting it is the safe direction.
 * - Replies are not kept on OpenAI's side (`store: false`).
 */
export function openaiModel(client: ResponsesClient = sdkClient()): Model {
  const asked = (call: ModelCall) => ({
    model: call.model,
    instructions: call.system,
    input: call.prompt,
    reasoning: { effort: 'low' as const },
    ...(call.search ? { tools: [{ type: 'web_search' as const }] } : {}),
  });

  return {
    billing: 'real',
    searches: true,

    // Counting is a separate call that generates nothing. It is what lets the cost caps be
    // checked before a call is paid for.
    async countInputTokens(call) {
      return (await client.countInputTokens(asked(call))).input_tokens;
    },

    async complete(call) {
      const response = await client.create({
        ...asked(call),
        max_output_tokens: call.maxOutputTokens,
        store: false,
        // The pages each search read come back only when asked for. They are what a link in
        // the work is checked against.
        ...(call.search ? { max_tool_calls: call.search.maxUses, include: ['web_search_call.action.sources' as const] } : {}),
      });
      if (response.status === 'failed') throw new Error(`OpenAI could not finish the reply. ${response.error?.message ?? ''}`.trim());

      const reply: ModelReply = {
        text: answerIn(response),
        // Cached input is billed for less. Counting it at the full rate overstates the cost
        // slightly, which is the safe direction for a cap.
        inputTokens: response.usage?.input_tokens ?? 0,
        // Thinking is included in this figure, as it is in the bill.
        outputTokens: response.usage?.output_tokens ?? 0,
        cutShort: response.status === 'incomplete',
      };
      if (!call.search) return reply;
      const calls = response.output.filter((item) => item.type === 'web_search_call');
      return { ...reply, searches: searchesIn(response), searchesCharged: calls.filter((item) => item.status === 'completed').length };
    },
  };
}

/**
 * The answer in a reply, as Markdown. A reply that searches can say what it is about to look
 * up before it does; only the text after the last search is the answer. The text already
 * carries its sources as links, placed by the API after the claims they support.
 */
function answerIn(response: Response): string {
  const lastSearch = response.output.findLastIndex((item) => item.type === 'web_search_call');
  return response.output
    .slice(lastSearch + 1)
    .flatMap((item) => (item.type === 'message' ? item.content : []))
    .map((part) => (part.type === 'output_text' ? part.text : ''))
    .join('');
}

/**
 * Every search in a reply, with the pages it read. A page the model went on to open is
 * added to the search before it, since it is a page the model was shown.
 */
function searchesIn(response: Response): Search[] {
  const searches: Search[] = [];
  for (const item of response.output) {
    if (item.type !== 'web_search_call') continue;
    const { action } = item;
    if (action.type === 'search') {
      const query = (action.queries?.length ? action.queries : [action.query ?? '']).join('; ');
      const found = (action.sources ?? []).map((source) => page(source.url));
      searches.push(item.status === 'failed' ? { query, found: [], failed: 'the search failed' } : { query, found });
    } else if (action.url && item.status === 'completed') {
      const opened = action.url;
      if (searches.length === 0) searches.push({ query: '', found: [] });
      const before = searches.at(-1);
      if (before && !before.found.some((known) => known.url === opened)) before.found.push(page(opened));
    }
  }
  return searches;
}

/** The API gives a page's address and no title, so the site's name stands in for one. */
function page(url: string): { url: string; title: string } {
  try {
    return { url, title: new URL(url).hostname.replace(/^www\./u, '') };
  } catch {
    return { url, title: 'source' };
  }
}
