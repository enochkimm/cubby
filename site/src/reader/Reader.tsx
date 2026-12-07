import { useEffect, useMemo, useRef } from 'react';
import type { RecordedWork } from '../../../src/recording.ts';
import { renderMarkdown, splitHeader } from './markdown.tsx';
import type { ImageSource } from './markdown.tsx';

interface Props {
  work: RecordedWork;
  teamName: string;
  colour: string;
  /** Where to load a picture the work links to. Pictures it cannot place are not shown. */
  imageFor: ImageSource;
  onClose: () => void;
}

/**
 * Shows one piece of saved work for reading. It is a native dialog, which keeps keyboard
 * focus inside it while open and closes on Escape without any code here.
 */
export function Reader({ work, teamName, colour, imageFor, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { meta, body } = useMemo(() => splitHeader(work.markdown), [work.markdown]);

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  // The title is shown from the header, so the first top-level heading in the text is dropped.
  const text = body.replace(/^#\s+.*\n?/m, '');

  return (
    <dialog ref={dialog} className="reader" aria-labelledby="reader-title" onClose={onClose} onClick={(event) => event.target === dialog.current && dialog.current.close()}>
      <article style={{ borderColor: colour }}>
        <header>
          <p className="by">
            {teamName}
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
      </article>
    </dialog>
  );
}
