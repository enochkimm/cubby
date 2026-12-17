import { createElement, Fragment } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import company from '../examples/game-studio/company.ts';
import { requests } from '../examples/game-studio/requests.ts';
import { renderInline, renderMarkdown, splitHeader } from '../site/src/reader/markdown.tsx';
import { excerptOf, plainWords } from '../site/src/replay/state.ts';
import { readRequest } from '../src/request/read.ts';

const html = (markdown: string) => renderToStaticMarkup(createElement(Fragment, null, renderMarkdown(markdown)));
const inline = (text: string) => renderToStaticMarkup(createElement(Fragment, null, renderInline(text)));

describe('the reader', () => {
  it('shows a picture only when it is one of the run\'s own files', () => {
    const own = (file: string) => (file === 'post office 1.png' ? 'runs/demo/post office 1.png' : undefined);
    const picture = (markdown: string) => renderToStaticMarkup(createElement(Fragment, null, renderMarkdown(markdown, own)));

    expect(picture('- [image 4:3] A post office\n\n  ![A post office](<./post office 1.png>)')).toBe(
      '<ul><li>[image 4:3] A post office</li></ul><figure><img src="runs/demo/post office 1.png" alt="A post office" loading="lazy"/></figure>',
    );
    // Not a file from this run: nothing is loaded.
    expect(picture('![Other](<./other.png>)')).toBe('<p class="no-image">Picture not shown: Other</p>');
  });

  it('never loads a picture from another site', () => {
    const anything = () => 'runs/demo/x.png';
    const rendered = renderToStaticMarkup(createElement(Fragment, null, renderMarkdown('![Tracker](https://example.com/pixel.png)\n\n![Up](../secret.png)', anything)));
    expect(rendered).not.toContain('<img');
    expect(rendered).toContain('Picture not shown: Tracker');
  });

  it('separates the header the engine writes from the text', () => {
    const { meta, body } = splitHeader('---\ntitle: "Concept: The Sorting Room"\nteam: design\nstatus: done\n---\n\n# Concept\n');
    expect(meta).toEqual({ title: 'Concept: The Sorting Room', team: 'design', status: 'done' });
    expect(body.trim()).toBe('# Concept');
  });

  it('leaves text with no header alone', () => {
    expect(splitHeader('# Just text')).toEqual({ meta: {}, body: '# Just text' });
  });

  it('puts list items that are set further in inside the item above them', () => {
    expect(html('- Accents, kept low:\n  - Dusty teal\n  - Soft ochre\n- Text: slate')).toBe('<ul><li>Accents, kept low:<ul><li>Dusty teal</li><li>Soft ochre</li></ul></li><li>Text: slate</li></ul>');
    expect(html('1. Send the request\n   - one message\n2. Hold the test')).toBe('<ol><li>Send the request<ul><li>one message</li></ul></li><li>Hold the test</li></ol>');
    // A list that starts set in is still one flat list, and a list of another kind ends it.
    expect(html('  - one\n  - two\n1. first')).toBe('<ul><li>one</li><li>two</li></ul><ol><li>first</li></ol>');
  });

  it('renders headings, paragraphs, lists and quotes', () => {
    expect(html('## Findings\n\nTwo lines\nof one paragraph.\n\n- one\n- two\n\n1. first\n2. second\n\n> A note.')).toBe(
      '<h2>Findings</h2><p>Two lines of one paragraph.</p><ul><li>one</li><li>two</li></ul><ol><li>first</li><li>second</li></ol><blockquote>A note.</blockquote>',
    );
  });

  it('keeps heading levels in order under the title, which the reader shows as the first heading', () => {
    expect(html('# Title again\n\n## Section\n\n### Part\n\n#### Detail')).toBe('<h2>Title again</h2><h2>Section</h2><h3>Part</h3><h4>Detail</h4>');
  });

  it('renders bold, italic, code and links', () => {
    expect(inline('**Loop.** An *evening* of `sorting`, see [the page](https://example.org/a).')).toBe(
      '<strong>Loop.</strong> An <em>evening</em> of <code>sorting</code>, see <a href="https://example.org/a" target="_blank" rel="noreferrer noopener">the page</a>.',
    );
  });

  it('links a bare address without swallowing the full stop after it', () => {
    expect(inline('Source: https://example.org/a.')).toBe('Source: <a href="https://example.org/a" target="_blank" rel="noreferrer noopener">https://example.org/a</a>.');
  });

  it('shows markup in the text as text, and never links anything but http and https', () => {
    const out = html('<img src=x onerror=alert(1)> and <script>alert(1)</script>\n\n[click](javascript:alert(1))');
    expect(out).not.toContain('<img');
    expect(out).not.toContain('<script');
    expect(out).not.toContain('href');
    expect(out).toContain('&lt;script&gt;');
  });

  it('keeps a code block as written', () => {
    expect(html('```\n- not a list\n**not bold**\n```')).toBe('<pre>- not a list\n**not bold**</pre>');
  });
});

describe('feed excerpts', () => {
  it('takes the first line of content, without Markdown marks', () => {
    expect(excerptOf('# What players enjoy\n\n**Summary.** Players come for the tone.')).toBe('What players enjoy');
    expect(excerptOf('VERDICT: revise\n1. The second finding has no source.')).toBe('1. The second finding has no source.');
  });

  it('shows a link as its label where Markdown is not rendered', () => {
    expect(plainWords('Steam app fee, only after **Steamworks** confirms it (source: [soonlab.ai](https://www.soonlab.ai/blog/steam/)). Not for payment now.')).toBe(
      'Steam app fee, only after Steamworks confirms it (source: soonlab.ai). Not for payment now.',
    );
    expect(excerptOf('- A demo helps ([itch.io](https://itch.io/post/1)).')).toBe('A demo helps (itch.io).');
  });

  it('shortens a long line', () => {
    const excerpt = excerptOf('word '.repeat(80), 40);
    expect(excerpt.length).toBeLessThanOrEqual(40);
    expect(excerpt.endsWith('…')).toBe(true);
  });

  it('cuts a long line between words, and a line with no space where the limit falls', () => {
    expect(excerptOf('It lists what a first playable needs, marked as suggestions rather than facts.', 62)).toBe('It lists what a first playable needs, marked as suggestions…');
    expect(excerptOf('Two prices were found, and the third was not listed anywhere.', 24)).toBe('Two prices were found…');
    expect(excerptOf(`https://example.com/${'a'.repeat(80)}`, 30)).toBe(`https://example.com/${'a'.repeat(9)}…`);
  });
});

describe('the preset requests', () => {
  it('each read as a chain of this company\'s teams', () => {
    for (const preset of requests) {
      const reading = readRequest(preset.request, company);
      expect(reading.ok, preset.id).toBe(true);
      if (reading.ok) expect(reading.steps.length, preset.id).toBeGreaterThanOrEqual(2);
    }
    expect(new Set(requests.map((p) => p.id)).size).toBe(requests.length);
  });
});
