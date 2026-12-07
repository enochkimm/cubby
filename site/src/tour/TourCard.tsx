import type { TourStop } from './stops.ts';

interface Props {
  stop: TourStop;
  /** Which stop this is, counting from 1. */
  number: number;
  total: number;
  onBack: () => void;
  onNext: () => void;
  onSkip: () => void;
  /** Ends the tour by starting a run. Offered on the last stop. */
  onPlay: () => void;
}

/**
 * The words for one stop of the tour, with the buttons that move through it. The visitor
 * sets the pace: nothing moves on by itself, and the tour can be left at any stop.
 */
export function TourCard({ stop, number, total, onBack, onNext, onSkip, onPlay }: Props) {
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
      <div className="actions">
        <button type="button" onClick={onBack} disabled={number === 1}>
          Back
        </button>
        <button type="button" className="primary" onClick={last ? onPlay : onNext}>
          {last ? 'Play a run' : 'Next'}
        </button>
        <button type="button" className="skip" onClick={onSkip}>
          {last ? 'Close' : 'Skip tour'}
        </button>
      </div>
    </section>
  );
}
