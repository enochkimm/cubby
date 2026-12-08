import type { ReactNode } from 'react';
import type { TourStop } from './stops.ts';

interface Props {
  stop: TourStop;
  /** Which stop this is, counting from 1. */
  number: number;
  total: number;
  onBack: () => void;
  onNext: () => void;
  onSkip: () => void;
  /** The requests to choose from, shown on the last stop, where picking one ends the tour. */
  children: ReactNode;
}

/**
 * The words for one stop of the tour, with the buttons that move through it. The visitor
 * sets the pace: nothing moves on by itself, and the tour can be left at any stop. The last
 * stop asks which request to watch.
 */
export function TourCard({ stop, number, total, onBack, onNext, onSkip, children }: Props) {
  const last = number === total;
  return (
    <section className="intro tour" aria-label="Tour">
      {/* Read out at each stop, since the camera move that goes with it cannot be seen by everyone. */}
      <div aria-live="polite">
        <p className="count">
          Tour, {number} of {total}
        </p>
        <h1>{stop.title}</h1>
        <p className="lede">{stop.text}</p>
      </div>
      {last && children}
      <div className="actions">
        <button type="button" onClick={onBack} disabled={number === 1}>
          Back
        </button>
        {!last && (
          <button type="button" className="primary" onClick={onNext}>
            Next
          </button>
        )}
        <button type="button" className="skip" onClick={onSkip}>
          {last ? 'Close' : 'Skip tour'}
        </button>
      </div>
    </section>
  );
}
