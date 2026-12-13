import type { ImageBrief } from './types.ts';

// A line that starts with [image] or [image 4:3], after a list marker of any kind or none,
// a tick box, or bold. The shape may be written 4:3 or 4x3, with a colon or a comma before
// it. A Markdown link whose text starts with the word is not a brief, and neither is a
// picture, which starts with "!".
const BRIEF_LINE = /^[ \t]*(?:[-*•]|\d+[.)])?[ \t]*(?:\[[ xX]\][ \t]*)?(?:\*\*|__)?\[image\b[ \t:,]*(?:(\d{1,2})[ \t]*[:x×][ \t]*(\d{1,2}))?[^\]\n]*\](?!\()[ \t]*(.+?)[ \t]*$/gimu;
const EMPHASIS = /\*\*|__/gu;
const DEFAULT_ASPECT = '4:3';

/**
 * Finds the image briefs in a piece of work. A team asks for a picture the same way it asks
 * for anything else it cannot do itself, with a list item in a fixed form:
 *
 *   - [image 4:3] A one-room village post office at dusk, lamplight, paper textures
 *
 * `line` is the whole matched line, so the caller can put the finished picture under it.
 * The prompt is the description alone: emphasis marks are formatting, and an image model
 * would read them as part of the picture.
 */
export function findImageBriefs(text: string): (ImageBrief & { line: string })[] {
  return [...text.matchAll(BRIEF_LINE)]
    .map((match) => ({
      line: match[0],
      aspect: match[1] && match[2] ? `${match[1]}:${match[2]}` : DEFAULT_ASPECT,
      // A colon or a dash between the marker and the description belongs to neither.
      prompt: (match[3] ?? '').replace(EMPHASIS, '').replace(/^[\s:—–-]+/u, '').trim(),
    }))
    .filter((brief) => brief.prompt !== '');
}

/** Puts a finished picture into the work, directly under the brief it was made from. */
export function placeImage(text: string, line: string, prompt: string, fileName: string): string {
  // Angle brackets let the file name contain spaces; the brief stays as the picture's description.
  const alt = prompt.replace(/[[\]]/g, '');
  return text.replace(line, `${line}\n\n  ![${alt}](<./${fileName}>)`);
}
