import { SEARCH_USD } from '../../src/cost/prices.ts';
import type { OfficeState } from './replay/state.ts';

/** How close to the job's cap the total has to be before the page says so. */
const NEAR = 0.8;

function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/**
 * What a job's cost is made of, and how near it is to the cap. A job that only used the
 * model has one figure and needs no table, so this shows nothing until a search or a
 * picture has been paid for or a picture has been turned down.
 *
 * The search figure is the number of searches at the listed price. The reading a search adds
 * is billed as model input, so it is inside the model's line.
 */
export function CostSplit({ state, capUsd }: { state: OfficeState; capUsd: number }) {
  const { searches, imagesUsd, imagesSkipped } = state.extras;
  const searchUsd = searches * SEARCH_USD;
  const made = state.images.length;
  const near = state.status === 'running' && state.costUsd >= capUsd * NEAR;
  if (searches === 0 && made === 0 && imagesSkipped === 0 && !near) return null;
  return (
    <div className="split">
      {(searches > 0 || made > 0) && (
        <dl>
          <dt>The model's writing and reading</dt>
          <dd>${Math.max(0, state.costUsd - searchUsd - imagesUsd).toFixed(4)}</dd>
          {searches > 0 && (
            <>
              <dt>{count(searches, 'web search', 'web searches')}</dt>
              <dd>${searchUsd.toFixed(2)}</dd>
            </>
          )}
          {made > 0 && (
            <>
              <dt>{count(made, 'picture', 'pictures')}</dt>
              <dd>${imagesUsd.toFixed(2)}</dd>
            </>
          )}
        </dl>
      )}
      {imagesSkipped > 0 && <p>{count(imagesSkipped, 'picture was asked for and not made', 'pictures were asked for and not made')}. The activity list says why.</p>}
      {near && <p className="near">Close to this job's limit. It is stopped before it could pass it.</p>}
    </div>
  );
}
