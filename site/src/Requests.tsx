import type { RunSummary } from '../../src/recording.ts';
import { modelName } from '../../src/cost/estimate.ts';
import { aboutMinutes, minutesAndSeconds } from '../../src/words.ts';
import { groupsOf } from './groups.ts';

interface Props {
  runs: RunSummary[];
  /** Starts the run for the request that was picked. */
  onPick: (id: string) => void;
}

/** How a run came to be, said first in its note: the visitor's own, a model's, or written by hand. */
function madeBy(run: RunSummary): string {
  return run.local ? 'Your run' : run.source.kind === 'scripted' ? 'Scripted demo' : 'Real run';
}

/** What is worth knowing about a run before choosing it. */
function notesOn(run: RunSummary): string[] {
  const ending = { done: '', blocked: 'stopped by a house rule', stopped: 'stopped at its spending limit', failed: 'did not finish' }[run.status ?? 'done'];
  const count = (n: number | undefined, one: string, many: string) => (n ? `${n} ${n === 1 ? one : many}` : '');
  // How long the job really took. A replay is shorter or longer, as the visitor likes.
  // In a series the runs are compared on time and cost, so the time is exact and the cost is said too.
  // Its heading says they are real runs.
  const took = !run.seconds ? '' : run.series ? `took ${minutesAndSeconds(run.seconds)}` : `took ${aboutMinutes(run.seconds).replace('about ', '')}`;
  const cost = !run.series || run.usd === undefined ? '' : run.usd < 0.01 ? 'cost under $0.01' : `cost $${run.usd.toFixed(2)}`;
  return [run.series ? '' : madeBy(run), count(run.teams, 'team', 'teams'), count(run.searches, 'web search', 'web searches'), count(run.pictures, 'picture', 'pictures'), took, cost, ending].filter(Boolean);
}

/**
 * The requests a visitor can watch the office take, each as a button that plays it. Shown
 * when the tour ends and when "Watch a recorded run" is pressed, which is when a visitor knows
 * enough to choose one.
 *
 * Runs are grouped by the company they were asked of, because each company has an office of
 * its own and choosing a run of another company changes the office on screen. A heading
 * says what kind of company each is. Under it, each run says how it was made: by a model,
 * by hand for a demo, or by the visitor in the local app.
 */
export function Requests({ runs, onPick }: Props) {
  const groups = groupsOf(runs);
  const anyReal = runs.some((run) => run.source.kind === 'model' && !run.local);
  return (
    <div className="requests">
      {groups.map((group, at) => {
        return (
          <section key={group.key} aria-labelledby={`requests-${at}`}>
            <h2 id={`requests-${at}`}>
              {group.title}
              {group.about && <small>{group.about}</small>}
            </h2>
            <ul>
              {group.runs.map((run) => (
                <li key={run.id}>
                  {/* The list takes the place of the button that opened it, so focus moves to its first choice. */}
                  <button type="button" autoFocus={run.id === groups[0]?.runs[0]?.id} onClick={() => onPick(run.id)}>
                    <b>{run.label}</b>
                    {/* Which model wrote it. In a series the model is the run's name, so it is not said twice. */}
                    {run.source.kind === 'model' && !run.series && (
                      <span className="model">
                        <span className="sr-only">Written by </span>
                        {modelName(run.source.model)}
                      </span>
                    )}
                    <small>{notesOn(run).join(', ')}</small>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <p className="key">
        {anyReal && 'A real run was written earlier by the model named under it and is replayed here. '}A scripted demo was written by hand.
      </p>
    </div>
  );
}
