import { useEffect, useMemo, useRef } from 'react';
import type { RecordedWork } from '../../../src/recording.ts';
import { renderMarkdown, splitHeader } from './markdown.tsx';
import type { ImageSource } from './markdown.tsx';

interface Props {
  /** The piece on the page. */
  work: RecordedWork;
  /** Everything the job has finished so far, in reading order, the summary first. */
  all: RecordedWork[];
  nameOf: (team: string) => string;
  colourOf: (team: string) => string;
  /** Where to load a picture the work links to. Pictures it cannot place are not shown. */
  imageFor: ImageSource;
  onPick: (file: string) => void;
  onClose: () => void;
}

/**
 * The finished work of a job, for reading: one piece on the page, and a list of the rest
 * beside it, so the summary and what every team made can be read through in one place. It is
 * a native dialog, which keeps keyboard focus inside it while open and closes on Escape
 * without any code here.
 */
export function Reader({ work, all, nameOf, colourOf, imageFor, onPick, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const page = useRef<HTMLElement>(null);
  const { meta, body } = useMemo(() => splitHeader(work.markdown), [work.markdown]);

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);
  // A new piece starts at its top. The braces matter: some browsers return a promise from
  // scrollTo, and React would take anything returned here for the effect's clean-up.
  useEffect(() => {
    page.current?.scrollTo(0, 0);
  }, [work.file]);

  // The title is shown from the header, so the first top-level heading in the text is dropped.
  const text = body.replace(/^#\s+.*\n?/m, '');
  const place = all.findIndex((piece) => piece.file === work.file);
  const next = all[place + 1];

  return (
    <dialog ref={dialog} className="reader" aria-labelledby="reader-title" onClose={onClose} onClick={(event) => event.target === dialog.current && dialog.current.close()}>
      <div className="sheets">
        {all.length > 1 && (
          <nav aria-label="The finished work">
            <p>The finished work</p>
            <ol>
              {all.map((piece) => (
                <li key={piece.file}>
                  <button type="button" aria-current={piece.file === work.file ? 'page' : undefined} onClick={() => onPick(piece.file)}>
                    <i style={{ background: colourOf(piece.team) }} />
                    <span>
                      <b>{nameOf(piece.team)}</b>
                      {piece.title}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </nav>
        )}
        <article ref={page} style={{ borderColor: colourOf(work.team) }}>
          <header>
            <p className="by">
              {nameOf(work.team)}
              {meta['lead'] && <> · written by {meta['lead']}</>}
              {meta['checked_by'] && <> · checked by {meta['checked_by']}</>}
              {work.status === 'blocked' && <> · blocked by a house rule</>}
            </p>
            <h1 id="reader-title">{meta['title'] ?? work.title}</h1>
            <form method="dialog">
              <button type="submit">Close</button>
            </form>
          </header>
          {renderMarkdown(text, imageFor)}
          {next && (
            <p className="onward">
              <button type="button" onClick={() => onPick(next.file)}>
                Next: {nameOf(next.team)}
              </button>
            </p>
          )}
        </article>
      </div>
    </dialog>
  );
}
