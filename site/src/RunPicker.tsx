import type { RunSummary } from '../../src/recording.ts';

interface Props {
  runs: RunSummary[];
  /** The run on screen, or null when a live run is showing. */
  current: string | null;
  disabled: boolean;
  onPick: (id: string) => void;
}

/**
 * The recorded runs a visitor can watch, grouped by company. It is a plain menu so that it
 * stays the same size however many runs there are, and works the same with a mouse, a
 * keyboard or a phone. Where a run's words came from is shown with the request, beside it.
 */
export function RunPicker({ runs, current, disabled, onPick }: Props) {
  if (runs.length < 2) return null;
  const companies = [...new Set(runs.map((run) => run.companyName))];
  return (
    <div className="runs">
      <label htmlFor="run">The request for the test run</label>
      <select id="run" value={current ?? ''} disabled={disabled} onChange={(event) => onPick(event.target.value)}>
        {/* Shown only while a live run is on screen, when none of the recordings is the current one. */}
        {current === null && <option value="">Your own run</option>}
        {companies.map((company) => (
          <optgroup key={company} label={company}>
            {runs
              .filter((run) => run.companyName === company)
              .map((run) => (
                <option key={run.id} value={run.id}>
                  {run.label}
                </option>
              ))}
          </optgroup>
        ))}
      </select>
    </div>
  );
}
