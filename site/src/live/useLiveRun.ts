import { useEffect, useState } from 'react';
import type { Stamped } from '../../../src/events.ts';
import type { RecordedWork } from '../../../src/recording.ts';
import type { Local } from '../local/session.ts';
import { applyEvent, initialState } from '../replay/state.ts';
import type { OfficeState } from '../replay/state.ts';

export interface LiveRun {
  state: OfficeState;
  running: boolean;
  /** The work saved so far, with its text, for the reader. */
  work: RecordedWork[];
  /** Why the run could not be followed, in words for the person watching. */
  problem: string | null;
}

/**
 * Follows a run that the local app is making, as it happens.
 *
 * The run itself goes on in the local app, on this computer, with the key kept there. The
 * page is only told what happens, one event at a time, and shows it exactly as it shows a
 * recorded run. Closing the page does not stop the run, and opening it again picks the run
 * back up from the start of what has happened so far.
 */
export function useLiveRun(local: Local | null | undefined, id: string | null, onOver: () => void): LiveRun {
  const [state, setState] = useState<OfficeState>(initialState);
  const [running, setRunning] = useState(id !== null);
  const [work, setWork] = useState<RecordedWork[]>([]);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!local || !id) return;
    const stop = new AbortController();
    setState(initialState);
    setWork([]);
    setProblem(null);
    setRunning(true);
    local
      .follow(
        id,
        (line) => {
          const { event, saved } = line as { event: Stamped; saved?: RecordedWork };
          setState((current) => applyEvent(current, event));
          if (saved) setWork((current) => [...current, saved]);
        },
        stop.signal,
      )
      .catch((error: unknown) => {
        if (!stop.signal.aborted) setProblem(error instanceof Error ? error.message : String(error));
      })
      .finally(() => {
        if (stop.signal.aborted) return;
        setRunning(false);
        onOver();
      });
    return () => stop.abort();
    // Following starts once for each run. The local app's functions are made anew on every
    // render and must not start it again.
  }, [id, local?.session.token]);

  return { state, running, work, problem };
}
