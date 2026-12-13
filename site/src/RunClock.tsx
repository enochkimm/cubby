import { useEffect, useState } from 'react';
import type { Company } from '../../src/company/types.ts';
import { aboutMinutes, clock, minutesAndSeconds } from '../../src/words.ts';
import type { OfficeState } from './replay/state.ts';
import { timeOf } from './replay/timing.ts';

/**
 * The time a run being made has taken so far, counting up, and a guess at what is left.
 * Shown only for a run that is really happening: a replay goes at whatever pace suits the
 * person watching, so its clock would say nothing about the job.
 *
 * The figures change every second, which is too often to read out. A screen reader is
 * given the clock as it stood when it was last asked, and is not interrupted by it.
 */
export function RunClock({ state, company }: { state: OfficeState; company: Company }) {
  const [now, setNow] = useState(() => Date.now());
  const running = state.status === 'running';
  useEffect(() => {
    if (!running) return;
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, [running]);

  if (!state.times.started) return null;
  const { elapsed, left } = timeOf(state, company, now);
  return (
    <p className="clock">
      {left === null ? (
        <>
          Took <b>{minutesAndSeconds(elapsed)}</b>
        </>
      ) : (
        <>
          <b role="timer" aria-live="off">
            {clock(elapsed)}
          </b>{' '}
          so far, {aboutMinutes(left)} left
        </>
      )}
    </p>
  );
}
