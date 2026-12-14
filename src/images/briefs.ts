import type { ImageBrief } from './types.ts';

// A line that starts with [image] or [image 4:3], after a list marker of any kind or none,
// a tick box, or bold. The shape may be written 4:3 or 4x3, with a colon or a comma before
// it. A Markdown link whose text starts with the word is not a brief, and neither is a
// picture, which starts with "!".
const BRIEF_LINE = /^[ \t]*(?:[-*•]|\d+[.)])?[ \t]*(?:\[[ xX]\][ \t]*)?(?:\*\*|__)?\[image\b[ \t:,]*(?:(\d{1,2})[ \t]*[:x×][ \t]*(\d{1,2}))?[^\]\n]*\](?!\()[ \t]*(.+?)[ \t]*$/gimu;
const EMPHASIS = /\*\*|__/gu;
const DEFAULT_ASPECT = '4:3';

// Under a heading that says the section is for images, a brief is also taken from a line
// that opens with the word and a shape in place of the brackets: "Image, 4:3: A kettle at
// dawn". The shape has to be there, so a sentence that merely starts with the word is not one.
const SECTION = /^#{1,4}[ \t]*(?:key[ \t]+)?images?\b[^\n]*$/imu;
const LOOSE_LINE = /^[ \t]*(?:[-*•]|\d+[.)])?[ \t]*(?:\*\*|__)?image\b[ \t]*\d?[ \t,(:]*(\d{1,2})[ \t]*[:x×][ \t]*(\d{1,2})[ \t]*\)?(?:\*\*|__)?[ \t]*[:—–-]?[ \t]*(.+?)[ \t]*$/iu;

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
  const found = [...text.matchAll(BRIEF_LINE)].map((match) => ({ at: match.index, line: match[0], shape: [match[1], match[2]], said: match[3] ?? '' }));
  for (const loose of looseUnder(text)) if (!found.some((brief) => brief.line.trim() === loose.line.trim())) found.push(loose);
  return found
    .sort((a, b) => a.at - b.at)
    .map(({ line, shape: [wide, high], said }) => ({
      line,
      aspect: wide && high ? `${wide}:${high}` : DEFAULT_ASPECT,
      // A colon or a dash between the marker and the description belongs to neither.
      prompt: said.replace(EMPHASIS, '').replace(/^[\s:—–-]+/u, '').trim(),
    }))
    .filter((brief) => brief.prompt !== '');
}

/** The briefs written without brackets, in the section of the work that is headed as its images. */
function looseUnder(text: string): { at: number; line: string; shape: (string | undefined)[]; said: string }[] {
  const heading = SECTION.exec(text);
  if (!heading) return [];
  const found = [];
  let at = heading.index + heading[0].length;
  for (const line of text.slice(at).split('\n')) {
    if (/^#{1,4}[ \t]/u.test(line)) break;
    const match = LOOSE_LINE.exec(line);
    if (match && line.trim()) found.push({ at: at + 1, line, shape: [match[1], match[2]], said: match[3] ?? '' });
    at += line.length + 1;
  }
  return found;
}

/** Puts a finished picture into the work, directly under the brief it was made from. */
export function placeImage(text: string, line: string, prompt: string, fileName: string): string {
  // Angle brackets let the file name contain spaces; the brief stays as the picture's description.
  const alt = prompt.replace(/[[\]]/g, '');
  return text.replace(line, `${line}\n\n  ![${alt}](<./${fileName}>)`);
}
