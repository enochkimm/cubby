import { useCallback, useEffect, useRef, useState } from 'react';
import type { Stamped } from '../../../src/events.ts';
import { applyEvent, initialState } from './state.ts';
import type { OfficeState } from './state.ts';

/** How long each kind of event stays on screen before the next, in milliseconds. */
function pause(event: Stamped): number {
  switch (event.type) {
    case 'speaking':
      // Planning, reviewing and grading involve a walk, so they are given longer.
      return event.phase === 'plan' ? 3200 : event.phase === 'review' ? 2600 : event.phase === 'grade' ? 3400 : 1500;
    case 'spoke':
    case 'reviewed':
    case 'graded':
      return 500;
    case 'work-saved':
      return 1900;
    case 'rule-broken':
    case 'approval-asked':
    case 'image-made':
    case 'image-skipped':
      return 1200;
    case 'handed-off':
      // Long enough for the coordinator to carry it most of the way.
      return 2400;
    case 'routed':
      return 1100;
    case 'step-started':
      return 900;
    default:
      return 80;
  }
}

/**
 * Plays a recorded job one event at a time. A recording keeps the order of events but not
 * their timing, because a scripted run takes milliseconds; the pauses here are chosen so a
 * person can follow who is doing what.
 */
export function useReplay(events: Stamped[] | null): { state: OfficeState; playing: boolean; play: () => void } {
  const [state, setState] = useState<OfficeState>(initialState);
  const [playing, setPlaying] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  const play = useCallback(() => {
    if (!events) return;
    window.clearTimeout(timer.current);
    setState(initialState);
    setPlaying(true);

    const step = (index: number) => {
      const event = events[index];
      if (!event) {
        setPlaying(false);
        return;
      }
      setState((current) => applyEvent(current, event));
      timer.current = window.setTimeout(() => step(index + 1), pause(event));
    };
    step(0);
  }, [events]);

  // A different recording starts from a quiet office; a half-played one must not carry over.
  useEffect(() => {
    window.clearTimeout(timer.current);
    setState(initialState);
    setPlaying(false);
    return () => window.clearTimeout(timer.current);
  }, [events]);

  return { state, playing, play };
}
