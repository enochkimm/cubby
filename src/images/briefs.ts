import type { ImageBrief } from './types.ts';

// A list item that starts with [image] or [image 4:3]. Writers sometimes set the marker in
// bold, so emphasis marks before it are allowed.
const BRIEF_LINE = /^[ \t]*[-*][ \t]*(?:\*\*|__)?\[image(?:[ \t]+(\d{1,2}:\d{1,2}))?\][ \t]*(.+?)[ \t]*$/gimu;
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
  return [...text.matchAll(BRIEF_LINE)].map((match) => ({ line: match[0], aspect: match[1] ?? DEFAULT_ASPECT, prompt: (match[2] ?? '').replace(EMPHASIS, '').trim() }));
}

/** Puts a finished picture into the work, directly under the brief it was made from. */
export function placeImage(text: string, line: string, prompt: string, fileName: string): string {
  // Angle brackets let the file name contain spaces; the brief stays as the picture's description.
  const alt = prompt.replace(/[[\]]/g, '');
  return text.replace(line, `${line}\n\n  ![${alt}](<./${fileName}>)`);
}
