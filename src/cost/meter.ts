import type { Budget } from '../company/types.ts';
import type { Model, ModelCall, ModelReply } from '../model/types.ts';
import type { CostLog } from './log.ts';
import { SEARCH_INPUT_TOKENS, SEARCH_USD, costUsd } from './prices.ts';

/** Thrown instead of making a call that could take spending past a cap. */
export class BudgetStop extends Error {
  readonly cap: 'job' | 'month';
  readonly limitUsd: number;
  readonly spentUsd: number;

  constructor(cap: 'job' | 'month', limitUsd: number, spentUsd: number, callUsd: number) {
    super(
      `Stopped at the ${cap === 'job' ? 'per-job' : 'monthly'} cost cap of $${limitUsd.toFixed(2)}: ` +
        `$${spentUsd.toFixed(4)} is spent and the next call could cost up to $${callUsd.toFixed(4)}.`,
    );
    this.name = 'BudgetStop';
    this.cap = cap;
    this.limitUsd = limitUsd;
    this.spentUsd = spentUsd;
  }
}

export type MeteredCall = (call: ModelCall) => Promise<ModelReply>;

interface MeterOptions {
  model: Model;
  budget: Budget;
  log: CostLog;
  job: string;
  now: () => Date;
  onCost?: (who: ModelCall['who'], usd: number, jobTotalUsd: number) => void;
}

/**
 * Wraps a model so that every call is checked against the caps before it is made and logged
 * after. The engine reaches a model only through the function this returns.
 *
 * The check prices the call at its worst case: the counted input plus the full output
 * allowance. A call is refused if that could pass a cap, so the caps hold even when a reply
 * runs to its limit, to the accuracy of the model's own input count and of the price table.
 * This is only sound while calls are made one at a time; two calls checked together could
 * each fit and still pass the cap between them.
 */
export function meter(options: MeterOptions): MeteredCall {
  const { model, budget, log, job, now } = options;

  return async (call) => {
    const inputTokens = await model.countInputTokens(call);
    // A call that may search is priced as if it made every search it is allowed, each at its
    // fee and with a guess at the reading it adds. That guess is the one soft spot in the
    // caps: see SEARCH_INPUT_TOKENS.
    const searches = call.search?.maxUses ?? 0;
    const worstCase = costUsd(call.model, inputTokens + searches * SEARCH_INPUT_TOKENS, call.maxOutputTokens) + searches * SEARCH_USD;

    const jobSpent = log.spentOnJob(job);
    if (jobSpent + worstCase > budget.perJobUsd) throw new BudgetStop('job', budget.perJobUsd, jobSpent, worstCase);
    const monthSpent = log.spentInMonth(now());
    if (monthSpent + worstCase > budget.perMonthUsd) throw new BudgetStop('month', budget.perMonthUsd, monthSpent, worstCase);

    const reply = await model.complete(call);
    const charged = reply.searchesCharged ?? 0;
    const usd = costUsd(call.model, reply.inputTokens, reply.outputTokens) + charged * SEARCH_USD;
    log.record({
      at: now().toISOString(),
      job,
      ...call.who,
      model: call.model,
      inputTokens: reply.inputTokens,
      outputTokens: reply.outputTokens,
      ...(charged > 0 ? { searches: charged } : {}),
      usd,
      billing: model.billing,
    });
    options.onCost?.(call.who, usd, jobSpent + usd);
    return reply;
  };
}
