import type { ReactNode } from 'react';

/**
 * A small Markdown renderer for the work teams save.
 *
 * It builds React elements and never sets HTML from a string, so text written by a model can
 * not inject markup or script into the page. It covers what the teams are asked to write:
 * headings, paragraphs, lists, quotes, code, bold, italic and links. Anything else is shown
 * as plain text. Only http and https links become links.
 *
 * A picture is shown only when the caller can supply it from the run's own files. A picture
 * anywhere else on the web is never loaded: it is shown as its description instead.
 */

export interface Document {
  /** The header the engine writes at the top of each file: title, team, status and so on. */
  meta: Record<string, string>;
  body: string;
}

/** Separates the header block from the text. */
export function splitHeader(markdown: string): Document {
  const match = /^---\n([\s\S]*?)\n---\n?/.exec(markdown);
  if (!match) return { meta: {}, body: markdown };

  const meta: Record<string, string> = {};
  for (const line of (match[1] ?? '').split('\n')) {
    const colon = line.indexOf(':');
    if (colon < 1) continue;
    const value = line.slice(colon + 1).trim();
    // Values the engine wrote with JSON.stringify are quoted; the rest are bare words.
    meta[line.slice(0, colon).trim()] = /^".*"$/.test(value) ? (JSON.parse(value) as string) : value;
  }
  return { meta, body: markdown.slice(match[0].length) };
}

// An address may hold a pair of round brackets, as a Wikipedia title such as "Unpacking_(video_game)" does.
const ADDRESS = 'https?:\\/\\/(?:[^\\s<>()\\]]|\\([^\\s<>()\\]]*\\))+';
const INLINE = new RegExp(`\\*\\*([^*\\n]+)\\*\\*|\\*([^*\\n]+)\\*|\`([^\`\\n]+)\`|\\[([^\\]\\n]+)\\]\\((${ADDRESS})\\)|(${ADDRESS})`, 'g');

function link(href: string, text: string, key: number): ReactNode {
  return (
    <a key={key} href={href} target="_blank" rel="noreferrer noopener">
      {text}
    </a>
  );
}

/** Bold, italic, code and links inside one line of text. */
export function renderInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let last = 0;
  let key = 0;
  for (const match of text.matchAll(INLINE)) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    const [whole, bold, italic, code, label, target, bare] = match;
    let used = whole.length;

    if (bold !== undefined) nodes.push(<strong key={key++}>{bold}</strong>);
    else if (italic !== undefined) nodes.push(<em key={key++}>{italic}</em>);
    else if (code !== undefined) nodes.push(<code key={key++}>{code}</code>);
    else if (label !== undefined && target !== undefined) nodes.push(link(target, label, key++));
    else if (bare !== undefined) {
      // A full stop or comma after a bare link belongs to the sentence, not the address.
      const address = bare.replace(/[.,;:!?]+$/, '');
      nodes.push(link(address, address, key++));
      used = address.length;
    }
    last = match.index + used;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

/** A picture on a line of its own: `![description](<./file name>)`, with or without the angle brackets. */
const IMAGE = /^\s*!\[([^\]]*)\]\(<?([^)>]+)>?\)\s*$/;

/** Given the file a picture links to, returns the address to load it from, or undefined to not load it. */
export type ImageSource = (file: string) => string | undefined;

const BULLET = /^\s*[-*]\s+/;
const NUMBER = /^\s*\d+[.)]\s+/;
const HEADING = /^(#{1,4})\s+(.*)$/;

/** How far a line is set in from the margin, counting a tab as four spaces. */
function indentOf(line: string): number {
  return (/^\s*/.exec(line)?.[0] ?? '').replace(/\t/g, '    ').length;
}

/** How much further in a list item has to start to belong to the item above it. */
const NESTED_BY = 2;

/** Renders the text of a piece of work. */
export function renderMarkdown(body: string, imageFor: ImageSource = () => undefined): ReactNode[] {
  const lines = body.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;

  // Gathers the run of lines that all match, starting at the current line.
  const take = (test: (line: string) => boolean): string[] => {
    const taken: string[] = [];
    while (i < lines.length && test(lines[i] ?? '')) taken.push(lines[i++] ?? '');
    return taken;
  };

  // A list starting at the current line. An item set further in than the list belongs to
  // the item above it, as a list of its own, which is how teams write a point with parts.
  const list = (key: number): ReactNode => {
    const first = lines[i] ?? '';
    const depth = indentOf(first);
    const ordered = NUMBER.test(first);
    const marker = ordered ? NUMBER : BULLET;
    const items: { text: string; inside: ReactNode[] }[] = [];
    while (i < lines.length) {
      const line = lines[i] ?? '';
      if (!BULLET.test(line) && !NUMBER.test(line)) break;
      const indent = indentOf(line);
      const above = items.at(-1);
      if (above && indent >= depth + NESTED_BY) above.inside.push(list(above.inside.length));
      else if (indent >= depth && marker.test(line)) {
        items.push({ text: line.replace(marker, ''), inside: [] });
        i++;
      } else break;
    }
    const List = ordered ? 'ol' : 'ul';
    return (
      <List key={key}>
        {items.map((item, n) => (
          <li key={n}>
            {renderInline(item.text)}
            {item.inside}
          </li>
        ))}
      </List>
    );
  };

  while (i < lines.length) {
    const line = lines[i] ?? '';
    const key = blocks.length;

    if (!line.trim()) {
      i++;
    } else if (line.startsWith('```')) {
      i++;
      const code = take((l) => !l.startsWith('```'));
      i++;
      blocks.push(<pre key={key}>{code.join('\n')}</pre>);
    } else if (HEADING.test(line)) {
      const [, hashes = '#', text = ''] = HEADING.exec(line) ?? [];
      // The reader shows the work's title as h1 and drops it from the text, so "##" is the
      // first level left and becomes h2. A stray second "#" is treated the same way.
      const Tag = (['h2', 'h2', 'h3', 'h4'] as const)[hashes.length - 1] ?? 'h4';
      blocks.push(<Tag key={key}>{renderInline(text)}</Tag>);
      i++;
    } else if (IMAGE.test(line)) {
      const [, description = '', file = ''] = IMAGE.exec(line) ?? [];
      // Only a file beside the work counts; "./" is how the engine links what it saved.
      const source = /^\.\//.test(file) ? imageFor(file.slice(2)) : undefined;
      blocks.push(
        source ? (
          <figure key={key}>
            <img src={source} alt={description} loading="lazy" />
          </figure>
        ) : (
          <p key={key} className="no-image">
            Picture not shown: {description || file}
          </p>
        ),
      );
      i++;
    } else if (/^\s*(?:---|\*\*\*)\s*$/.test(line)) {
      blocks.push(<hr key={key} />);
      i++;
    } else if (line.startsWith('>')) {
      const quote = take((l) => l.startsWith('>')).map((l) => l.replace(/^>\s?/, ''));
      blocks.push(<blockquote key={key}>{renderInline(quote.join(' '))}</blockquote>);
    } else if (BULLET.test(line) || NUMBER.test(line)) {
      blocks.push(list(key));
    } else {
      const paragraph = take((l) => l.trim() !== '' && !HEADING.test(l) && !BULLET.test(l) && !NUMBER.test(l) && !IMAGE.test(l) && !l.startsWith('>') && !l.startsWith('```'));
      blocks.push(<p key={key}>{renderInline(paragraph.join(' '))}</p>);
    }
  }
  return blocks;
}
