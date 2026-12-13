import type { RunSummary } from '../../src/recording.ts';

interface Props {
  runs: RunSummary[];
  /** Starts the run for the request that was picked. */
  onPick: (id: string) => void;
}

/** What wrote a run's words, as a heading for the runs that share it. */
function writerOf(run: RunSummary): string {
  return run.source.kind === 'scripted' ? 'Scripted demo, written by hand' : `Real runs, written by ${run.source.model}`;
}

/** What is worth knowing about a run before choosing it, beyond whose office it is. */
function notesOn(run: RunSummary): string[] {
  const ending = { done: '', blocked: 'stopped by a house rule', stopped: 'stopped at its spending limit', failed: 'did not finish' }[run.status ?? 'done'];
  const count = (n: number | undefined, one: string, many: string) => (n ? `${n} ${n === 1 ? one : many}` : '');
  return [run.companyName, count(run.teams, 'team', 'teams'), count(run.searches, 'web search', 'web searches'), count(run.pictures, 'picture', 'pictures'), ending].filter(Boolean);
}

/**
 * The requests a visitor can watch the office take, each as a button that plays it. Shown
 * when the tour ends and when "Watch a test run" is pressed, which is when a visitor knows
 * enough to choose one.
 *
 * Runs are grouped by what wrote them, because the same request can be listed twice: once
 * as a model answered it, and once as the hand-written demo. Each says whose office it is,
 * since a request may belong to another company than the one on screen.
 */
export function Requests({ runs, onPick }: Props) {
  const writers = [...new Set(runs.map(writerOf))];
  return (
    <div className="requests">
      {writers.map((writer, group) => (
        <section key={writer} aria-labelledby={`requests-${group}`}>
          <h2 id={`requests-${group}`}>{writer}</h2>
          <ul>
            {runs
              .filter((run) => writerOf(run) === writer)
              .map((run) => (
                <li key={run.id}>
                  {/* The list takes the place of the button that opened it, so focus moves to its first choice. */}
                  <button type="button" autoFocus={run.id === runs[0]?.id} onClick={() => onPick(run.id)}>
                    <b>{run.label}</b>
                    <small>{notesOn(run).join(', ')}</small>
                  </button>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
