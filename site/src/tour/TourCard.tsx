import type { ReactNode } from 'react';
import type { TourStop } from './stops.ts';

interface Props {
  stop: TourStop;
  /** The colour of the team this stop is about, if it is about one. */
  colour: string | undefined;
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
export function TourCard({ stop, colour, number, total, onBack, onNext, onSkip, children }: Props) {
  const last = number === total;
  return (
    <section className="intro tour guide" data-tab="Tour" aria-label="Tour" style={colour ? { borderTopColor: colour } : undefined}>
      {/* Read out at each stop, since the camera move that goes with it cannot be seen by everyone. */}
      <div aria-live="polite">
        <p className="count">
          Stop {number} of {total}
        </p>
        <h1>{stop.title}</h1>
        <p className="lede">{stop.text}</p>
      </div>
      {last && children}
      {/* On a phone this foot stays at the bottom of the screen, so the way on is always in reach. */}
      <div className="foot">
        {/* How far through the tour this is, at a glance. The count above says the same in words. */}
        <ol className="progress" aria-hidden="true">
          {Array.from({ length: total }, (_, i) => (
            <li key={i} className={i < number ? 'seen' : undefined} />
          ))}
        </ol>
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
      </div>
    </section>
  );
}
