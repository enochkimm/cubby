import type { RunSummary } from '../../src/recording.ts';

interface Props {
  runs: RunSummary[];
  /** Starts the run for the request that was picked. */
  onPick: (id: string) => void;
}

/**
 * The requests a visitor can watch the office take, each as a button that plays it. Shown
 * when the tour ends and when "Watch a test run" is pressed, which is when a visitor knows
 * enough to choose one. Each says whose office it is, since a request may belong to another
 * company than the one on screen.
 */
export function Requests({ runs, onPick }: Props) {
  return (
    <ul className="requests" aria-label="Requests to watch">
      {runs.map((run, index) => (
        <li key={run.id}>
          {/* The list takes the place of the button that opened it, so focus moves to its first choice. */}
          <button type="button" autoFocus={index === 0} onClick={() => onPick(run.id)}>
            <b>{run.label}</b>
            <small>{run.companyName}</small>
          </button>
        </li>
      ))}
    </ul>
  );
}
