import { useCallback, useEffect, useRef, useState } from 'react';
import type { Stamped } from '../../../src/events.ts';
import { applyEvent, initialState } from './state.ts';
import type { OfficeState } from './state.ts';

/** How long each kind of event stays on screen before the next, in milliseconds. */
function pause(event: Stamped): number {
  switch (event.type) {
    case 'speaking':
      // Planning, reviewing and grading involve a walk, so they are given longer. The summary is
      // written at the front desk, which is the longest walk of all from the last room graded.
      // Choosing the teams is the first thing a visitor sees happen, so it is given time to be read.
      return event.phase === 'plan' ? 3200 : event.phase === 'review' || event.phase === 'route' ? 2600 : event.phase === 'grade' ? 3400 : event.phase === 'summary' ? 4600 : 1500;
    case 'spoke':
    case 'reviewed':
    case 'graded':
      return 500;
    case 'work-saved':
      return 1900;
    case 'rule-broken':
    case 'approval-asked':
    case 'searched':
    case 'image-made':
    case 'image-skipped':
      return 1200;
    case 'handed-off':
      // Long enough for the coordinator to carry it most of the way.
      return 3000;
    case 'routed':
      return 1100;
    case 'step-started':
      return 900;
    default:
      return 80;
  }
}

/** The speeds a replay can be watched at. The office moves at the same multiple. */
export const SPEEDS = [1, 2, 4] as const;
export type Speed = (typeof SPEEDS)[number];

/**
 * Plays a recorded job one event at a time. A recording keeps the order of events but not
 * their timing, because a scripted run takes milliseconds; the pauses here are chosen so a
 * person can follow who is doing what, and a visitor in a hurry can shorten them.
 */
export interface Replay {
  state: OfficeState;
  playing: boolean;
  /** True while a run is part-way through and held there. */
  paused: boolean;
  /** Starts the run from the beginning. */
  play: () => void;
  pause: () => void;
  resume: () => void;
  /** Puts the run away unplayed, as it was before anything was watched. */
  reset: () => void;
  /** Goes straight to the end of the run, for a visitor who wants what was made and not the making of it. */
  skip: () => void;
  speed: Speed;
  setSpeed: (speed: Speed) => void;
}

export function useReplay(events: Stamped[] | null): Replay {
  const [speed, setSpeed] = useState<Speed>(1);
  // Read when each pause is set, so a change of speed takes hold from the next event on.
  const pace = useRef<Speed>(1);
  pace.current = speed;
  const [state, setState] = useState<OfficeState>(initialState);
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  /** The event to show next, so a paused run picks up where it stopped. */
  const next = useRef(0);

  const step = useCallback(
    (index: number) => {
      const event = events?.[index];
      if (!event) {
        setPlaying(false);
        return;
      }
      setState((current) => applyEvent(current, event));
      next.current = index + 1;
      timer.current = window.setTimeout(() => step(index + 1), pause(event) / pace.current);
    },
    [events],
  );

  const play = useCallback(() => {
    if (!events) return;
    window.clearTimeout(timer.current);
    setState(initialState);
    setPlaying(true);
    setPaused(false);
    step(0);
  }, [events, step]);

  const hold = useCallback(() => {
    window.clearTimeout(timer.current);
    setPaused(true);
  }, []);

  const resume = useCallback(() => {
    setPaused(false);
    step(next.current);
  }, [step]);

  const reset = useCallback(() => {
    window.clearTimeout(timer.current);
    next.current = 0;
    setState(initialState);
    setPlaying(false);
    setPaused(false);
  }, []);

  const skip = useCallback(() => {
    if (!events) return;
    window.clearTimeout(timer.current);
    // Every event still to come is applied at once, so the end is the same one playing would reach.
    const rest = events.slice(next.current);
    setState((current) => rest.reduce(applyEvent, current));
    next.current = events.length;
    setPlaying(false);
    setPaused(false);
  }, [events]);

  // A different recording starts from a quiet office; a half-played one must not carry over.
  useEffect(() => {
    window.clearTimeout(timer.current);
    setState(initialState);
    setPlaying(false);
    setPaused(false);
    return () => window.clearTimeout(timer.current);
  }, [events]);

  return { state, playing, paused, play, pause: hold, resume, reset, skip, speed, setSpeed };
}
