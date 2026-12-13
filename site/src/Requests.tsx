import type { RunSummary } from '../../src/recording.ts';
import { aboutMinutes } from '../../src/words.ts';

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
  const companies = [...new Set(runs.map((run) => run.company))];
  const models = [...new Set(runs.flatMap((run) => (run.source.kind === 'model' && !run.local ? [run.source.model] : [])))];
  return (
    <div className="requests">
      {companies.map((company, group) => {
        const theirs = runs.filter((run) => run.company === company);
        const about = theirs.find((run) => run.companyIs)?.companyIs;
        return (
          <section key={company} aria-labelledby={`requests-${group}`}>
            <h2 id={`requests-${group}`}>
              {theirs[0]?.companyName}
              {about && <small>{about}</small>}
            </h2>
            <ul>
              {theirs.map((run) => (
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
        );
      })}
      <p className="key">
        {models.length > 0 && `A real run was written by a model (${models.join(', ')}) earlier and is replayed here. `}A scripted demo was written by hand.
      </p>
    </div>
  );
}
