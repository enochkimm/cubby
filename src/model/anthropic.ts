import Anthropic from '@anthropic-ai/sdk';
import type { Search } from '../search/ledger.ts';
import type { Model, ModelCall, ModelReply } from './types.ts';

/** The two SDK methods this file uses. Tests pass a stand-in with the same shape. */
export type MessagesClient = { messages: Pick<Anthropic['messages'], 'create' | 'countTokens'> };

type Block = Anthropic.Messages.ContentBlock;

/**
 * How many times a reply that the API hands back part-way is sent back to be finished. The
 * API does this when a turn spends a long time searching.
 */
const MOST_RESUMES = 2;

/**
 * Claude, through the Anthropic API. The key is read from the ANTHROPIC_API_KEY environment
 * variable by the SDK; it is never passed around or logged here.
 */
export function anthropicModel(client: MessagesClient = new Anthropic()): Model {
  const body = (call: ModelCall) => ({
    model: call.model,
    system: call.system,
    messages: [{ role: 'user' as const, content: call.prompt }],
    // The search runs on Anthropic's side: the API searches, the model reads the pages, and
    // the reply comes back with the searches and their results in it.
    ...(call.search ? { tools: [{ type: 'web_search_20250305' as const, name: 'web_search' as const, max_uses: call.search.maxUses }] } : {}),
  });

  return {
    billing: 'real',
    searches: true,

    // Counting is a separate, free API call. It is what lets the cost caps be checked before
    // a call is paid for rather than after.
    async countInputTokens(call) {
      const count = await client.messages.countTokens(body(call));
      return count.input_tokens;
    },

    async complete(call) {
      const request = body(call);
      let message = await client.messages.create({ ...request, max_tokens: call.maxOutputTokens });
      const blocks: Block[] = [...message.content];
      const used = usageOf(message);

      for (let resumes = 0; message.stop_reason === 'pause_turn' && resumes < MOST_RESUMES; resumes++) {
        // Each request has its own allowance, so the second is given only what the first left.
        const left = call.maxOutputTokens - used.outputTokens;
        if (left < 1) break;
        // The part-finished reply goes back exactly as it came, encrypted search results and all.
        message = await client.messages.create({ ...request, max_tokens: left, messages: [...request.messages, { role: 'assistant', content: [...blocks] as Anthropic.Messages.ContentBlockParam[] }] });
        blocks.push(...message.content);
        const more = usageOf(message);
        used.inputTokens += more.inputTokens;
        used.outputTokens += more.outputTokens;
        used.searchesCharged += more.searchesCharged;
      }

      const reply: ModelReply = {
        text: answerIn(blocks),
        inputTokens: used.inputTokens,
        outputTokens: used.outputTokens,
        // Thinking is spent from the same allowance as the text, so a reply can run out before
        // a word of it is written. See model/room.ts for what is done about it.
        cutShort: message.stop_reason === 'max_tokens' || message.stop_reason === 'pause_turn',
      };
      return call.search ? { ...reply, searches: searchesIn(blocks), searchesCharged: used.searchesCharged } : reply;
    },
  };
}

function usageOf(message: Anthropic.Messages.Message): { inputTokens: number; outputTokens: number; searchesCharged: number } {
  const usage = message.usage;
  return {
    // Cached input is billed at a different rate. Counting it at the full rate overstates
    // the cost slightly, which is the safe direction for a cap.
    inputTokens: usage.input_tokens + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0),
    outputTokens: usage.output_tokens,
    searchesCharged: usage.server_tool_use?.web_search_requests ?? 0,
  };
}

/**
 * The answer in a reply, as Markdown.
 *
 * A reply can open with thinking, and one that searches is a sequence: a remark, a search,
 * its results, perhaps another search, and then the answer. Only the text after the last
 * search result is the answer. What came before is the model saying what it is about to
 * look up.
 *
 * The API marks which page each claim in the answer came from. Those marks become links
 * placed straight after the claim, so the sources in a piece of work are the pages the
 * model was actually shown, not ones it wrote from memory. A link is labelled with its
 * site's name: a page's full title after every claim buries the sentence it follows.
 */
function answerIn(blocks: Block[]): string {
  const lastResult = blocks.findLastIndex((block) => block.type === 'web_search_tool_result');
  return blocks
    .slice(lastResult + 1)
    .map((block) => {
      if (block.type !== 'text') return '';
      const pages = new Set<string>();
      for (const citation of block.citations ?? []) {
        if (citation.type === 'web_search_result_location') pages.add(citation.url);
      }
      return block.text + [...pages].map((url) => ` ([${siteOf(url)}](${linkAddress(url)}))`).join('');
    })
    .join('');
}

/** Every search in a reply, paired with what it returned. */
function searchesIn(blocks: Block[]): Search[] {
  const searches: Search[] = [];
  for (const block of blocks) {
    if (block.type !== 'server_tool_use' || block.name !== 'web_search') continue;
    const query = String((block.input as { query?: unknown }).query ?? '');
    const result = blocks.find((other) => other.type === 'web_search_tool_result' && other.tool_use_id === block.id);
    if (result?.type !== 'web_search_tool_result') {
      searches.push({ query, found: [], failed: 'no result came back' });
    } else if (Array.isArray(result.content)) {
      searches.push({ query, found: result.content.map((page) => ({ url: page.url, title: page.title })) });
    } else {
      searches.push({ query, found: [], failed: result.content.error_code });
    }
  }
  return searches;
}

/** The name a reader knows a site by: its host, without the "www". */
function siteOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./u, '');
  } catch {
    return 'source';
  }
}

/** Round brackets and spaces would end a Markdown link's address early. */
function linkAddress(url: string): string {
  return url.replace(/\(/gu, '%28').replace(/\)/gu, '%29').replace(/\s/gu, '%20');
}
