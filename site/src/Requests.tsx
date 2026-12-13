import type { RunSummary } from '../../src/recording.ts';
import { modelName } from '../../src/cost/estimate.ts';
import { aboutMinutes, shortTime } from '../../src/words.ts';
import { groupsOf } from './groups.ts';
import type { Choice } from './groups.ts';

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
  const took = run.seconds ? `took ${aboutMinutes(run.seconds).replace('about ', '')}` : '';
  return [madeBy(run), count(run.teams, 'team', 'teams'), count(run.searches, 'web search', 'web searches'), count(run.pictures, 'picture', 'pictures'), took, ending].filter(Boolean);
}

const costOf = (usd: number | undefined) => (usd === undefined ? '' : usd < 0.01 ? 'under 1¢' : `$${usd.toFixed(2)}`);

/**
 * One request that was run on several models: the request once, and a button for each
 * model saying what that run took and cost. They are compared on time and cost, so the time
 * is exact here where other runs round theirs.
 */
function ModelChoice({ choice, first, onPick }: { choice: Extract<Choice, { kind: 'models' }>; first: boolean; onPick: (id: string) => void }) {
  const title = `models-${choice.series}`;
  return (
    <div className="by-model" role="group" aria-labelledby={title}>
      <b id={title}>{choice.label}</b>
      <small>A real run on each model. Pick one to watch. Each was run once, so some of the difference is chance.</small>
      <div>
        {choice.runs.map((run, at) => {
          const name = run.source.kind === 'model' ? modelName(run.source.model) : run.label;
          return (
            <button key={run.id} type="button" autoFocus={first && at === 0} onClick={() => onPick(run.id)}>
              {/* The maker's name is the same on every button, so it is read out and not shown. */}
              <b>{name.startsWith('Claude ') ? [<span key="maker" className="sr-only">Claude </span>, name.slice(7)] : name}</b>
              <small>{[run.seconds ? shortTime(run.seconds) : '', costOf(run.usd)].filter(Boolean).join(', ')}</small>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * The requests a visitor can watch the office take, each as a button that plays it. Shown
 * when the tour ends and when "Watch a recorded run" is pressed, which is when a visitor knows
 * enough to choose one.
 *
 * Runs are grouped by the company they were asked of, because each company has an office of
 * its own and choosing a run of another company changes the office on screen. A heading
 * says what kind of company each is. Under it, each run says how it was made: by a model,
 * by hand for a demo, or by the visitor in the local app. A request that was run on several
 * models is listed once, with a button for each model.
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
              {group.choices.map((choice, nth) => {
                // The list takes the place of the button that opened it, so focus moves to its first choice.
                const first = at === 0 && nth === 0;
                if (choice.kind === 'models') {
                  return (
                    <li key={choice.series}>
                      <ModelChoice choice={choice} first={first} onPick={onPick} />
                    </li>
                  );
                }
                const { run } = choice;
                return (
                  <li key={run.id}>
                    <button type="button" autoFocus={first} onClick={() => onPick(run.id)}>
                      <b>{run.label}</b>
                      {/* Which model wrote it. */}
                      {run.source.kind === 'model' && (
                        <span className="model">
                          <span className="sr-only">Written by </span>
                          {modelName(run.source.model)}
                        </span>
                      )}
                      <small>{notesOn(run).join(', ')}</small>
                    </button>
                  </li>
                );
              })}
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
