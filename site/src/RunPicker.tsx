import type { RunSummary } from '../../src/recording.ts';
import { modelName } from '../../src/cost/estimate.ts';
import { groupsOf } from './groups.ts';

interface Props {
  runs: RunSummary[];
  /** The run on screen, or null when a live run is showing. */
  current: string | null;
  disabled: boolean;
  onPick: (id: string) => void;
}

/**
 * The recorded runs a visitor can watch next, grouped as the list of requests groups them, on the card of a run that
 * is over or held. Picking one plays it. It is a plain menu so that it stays the same size
 * however many runs there are, and works the same with a mouse, a keyboard or a phone.
 */
export function RunPicker({ runs, current, disabled, onPick }: Props) {
  if (runs.length < 2) return null;
  return (
    <div className="runs">
      <label htmlFor="run">Watch another request</label>
      <select id="run" value={current ?? ''} disabled={disabled} onChange={(event) => onPick(event.target.value)}>
        {/* Shown only while a live run is on screen, when none of the recordings is the current one. */}
        {current === null && <option value="">Your own run</option>}
        {groupsOf(runs).map((group) => (
          <optgroup key={group.key} label={group.title}>
            {group.runs.map((run) => (
              <option key={run.id} value={run.id}>
                {/* Runs of one request on several models share its words, so the model tells them apart. */}
                {run.series && run.source.kind === 'model' ? `${run.label} (${modelName(run.source.model)})` : run.label}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </div>
  );
}
