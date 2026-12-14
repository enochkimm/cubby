import { describe, expect, it } from 'vitest';
import gameStudio from '../examples/game-studio/company.ts';
import { findProposals } from '../src/approvals/proposals.ts';
import { findImageBriefs } from '../src/images/briefs.ts';
import { parseGrade } from '../src/job/coordinator.ts';
import type { MeteredCall } from '../src/cost/meter.ts';
import { withSecondTry } from '../src/model/room.ts';
import type { ModelReply } from '../src/model/types.ts';
import { readRequest } from '../src/request/read.ts';
import { countSources, linksIn, sameLink } from '../src/rules/required-sources.ts';
import { parseAssignments, parseReview, tidyWork, titleOf } from '../src/team/parse.ts';

/**
 * cubby asks a model to write a few things in a set form, and reads them back with patterns.
 * A model does not always keep to the form, and a different model keeps to it differently.
 * These are the other ways each thing has been seen written, or plausibly could be, with what
 * the reader should make of each. Where a reader cannot tell, it has a safe answer, and
 * that is tested too.
 */

const teammates = [
  { name: 'Ben', title: 'Digger', personality: 'Thorough.' },
  { name: 'Jean-Luc', title: 'Charts', personality: 'Neat.' },
];
const tasks = (reply: string) => parseAssignments(reply, teammates).map((a) => a.task);

describe('the lead\'s split of the work, however it is laid out', () => {
  it.each([
    ['plain lines', 'Ben: dig\nJean-Luc: chart it'],
    ['a list with bold names', '- **Ben**: dig\n- **Jean-Luc**: chart it'],
    ['the colon inside the bold', '* **Ben:** dig\n* **Jean-Luc:** chart it'],
    ['numbered, with dashes', '1. Ben — dig\n2. Jean-Luc – chart it'],
    ['each person\'s job after the name', 'Ben (Digger): dig\nJean-Luc (Charts): chart it'],
    ['a table', '| Who | What |\n| --- | --- |\n| Ben | dig |\n| Jean-Luc | chart it |'],
    ['names as headings', '### Ben\ndig\n\n### Jean-Luc\nchart it'],
    ['names in bold on lines of their own', '**Ben**\n- dig\n\n**Jean-Luc**\n- chart it'],
    ['a line of its own before the split', 'Here is how I would split it:\n\nBen: dig\nJean-Luc: chart it'],
    ['other capitals', 'BEN: dig\njean-luc: chart it'],
  ])('reads %s', (_, reply) => {
    expect(tasks(reply)).toEqual(['dig', 'chart it']);
  });

  it('gives everyone a piece when one name cannot be found, and when none can', () => {
    expect(tasks('Ben: dig\nThe charts can wait.')).toEqual(['dig', expect.stringContaining('best fits your focus')]);
    expect(tasks('We should all pitch in.')).toEqual([expect.stringContaining('best fits'), expect.stringContaining('best fits')]);
  });

  it('does not take a longer name for a shorter one', () => {
    expect(tasks('Benjamin: dig\nJean-Luc: chart it')[0]).toContain('best fits your focus');
  });
});

describe('the checker\'s verdict, however it is written', () => {
  it.each(['VERDICT: approve', 'Verdict: Approved', '**VERDICT: APPROVE**', '**Verdict:** approve', 'VERDICT - approve', 'VERDICT — approve.', '## Verdict: approve', '> VERDICT: approve', 'Verdict = approve'])(
    'reads "%s" as an approval',
    (line) => {
      expect(parseReview(`${line}\nGood work.`)).toEqual({ verdict: 'approve', notes: 'Good work.' });
    },
  );

  it.each(['VERDICT: revise', 'Verdict: Revision needed', '**VERDICT:** REVISE', 'VERDICT: reject', 'Verdict - revise'])('reads "%s" as a call for changes', (line) => {
    expect(parseReview(`${line}\n1. Shorter.`)).toEqual({ verdict: 'revise', notes: '1. Shorter.' });
  });

  it('finds the verdict under a line or two of the checker\'s own', () => {
    expect(parseReview('Here is my review.\n\nVERDICT: approve\nGood.')).toEqual({ verdict: 'approve', notes: 'Good.' });
  });

  it('does not take an approval with conditions for an approval, and keeps what was asked', () => {
    for (const line of ['VERDICT: approve with changes', 'VERDICT: approve, but fix the title', 'Verdict: Approved pending two fixes', 'VERDICT: approve once the price is sourced']) {
      const review = parseReview(`${line}\n1. Fix the title.`);
      expect(review.verdict).toBe('revise');
      expect(review.notes).toContain('1. Fix the title.');
      expect(review.notes).toContain(line);
    }
  });

  it('calls for changes when it cannot tell, and when the word turns up only deep in the review', () => {
    expect(parseReview('Looks fine to me.').verdict).toBe('revise');
    expect(parseReview(`${'A long line of review.\n'.repeat(8)}VERDICT: approve`).verdict).toBe('revise');
  });
});

describe('the front desk\'s grade, however it is written', () => {
  it.each(['GRADE: pass', 'Grade: Pass.', '**GRADE: PASS**', '**Grade:** passed', 'GRADE - pass', 'Here is my grade.\n\nGRADE: pass'])('reads "%s" as a pass', (reply) => {
    expect(parseGrade(reply).verdict).toBe('pass');
  });

  it.each(['GRADE: redo\n1. Add prices.', 'Grade: fail', 'GRADE: needs work', 'It is fine.'])('reads "%s" as a redo', (reply) => {
    expect(parseGrade(reply).verdict).toBe('redo');
  });
});

describe('a request to spend or send, however it is written', () => {
  it.each([
    ['- [spend $40] Two sketches', 40],
    ['* [spend $1,200.50] Sketches for a trailer', 1200.5],
    ['1. [spend $40] Two sketches', 40],
    ['[spend $40] Two sketches', 40],
    ['- **[spend $40]** Two sketches', 40],
    ['- [Spend: $40] Two sketches', 40],
    ['- [spend 40 USD] Two sketches', 40],
    ['- [spend up to $40] Two sketches', 40],
    ['- [spend ~$40] Two sketches', 40],
    ['- [ ] [spend $40] Two sketches', 40],
    ['- [spend $40]: Two sketches', 40],
  ])('reads "%s"', (line, usd) => {
    expect(findProposals(`## Needs approval\n\n${line}\n`)).toEqual([{ kind: 'spend', what: expect.stringContaining('ketch') as string, usd }]);
  });

  it('counts a range as its larger end, since that is what approving it could cost', () => {
    expect(findProposals('- [spend $40-60] Sketches')[0]?.usd).toBe(60);
    expect(findProposals('- [spend $40 to $60] Sketches')[0]?.usd).toBe(60);
  });

  it('reads a request to send, with or without who it is for', () => {
    expect(findProposals('- [send] Post it on the devlog\n2. [send to the client] The six-line check\n- **[Send]** A thank-you note')).toEqual([
      { kind: 'send', what: 'Post it on the devlog' },
      { kind: 'send', what: 'The six-line check' },
      { kind: 'send', what: 'A thank-you note' },
    ]);
  });

  it('leaves alone a link, a sentence and a kind it does not know', () => {
    expect(findProposals('- [Send us feedback](https://example.org/feedback)\nWe could [spend $40] on sketches.\n- [hold] Decide later')).toEqual([]);
  });
});

describe('a brief for a picture, however it is written', () => {
  it.each([
    ['- [image 16:9] A kettle at dawn', '16:9'],
    ['* [Image 16:9] A kettle at dawn', '16:9'],
    ['1. [image 16:9] A kettle at dawn', '16:9'],
    ['[image 16:9] A kettle at dawn', '16:9'],
    ['- **[image 16:9]** A kettle at dawn', '16:9'],
    ['- [image: 16:9] A kettle at dawn', '16:9'],
    ['- [image 16x9] A kettle at dawn', '16:9'],
    ['- [image 16:9]: A kettle at dawn', '16:9'],
    ['- [image 16:9] — A kettle at dawn', '16:9'],
    ['- [image, 16:9, hero] A kettle at dawn', '16:9'],
    ['- [image] A kettle at dawn', '4:3'],
    ['- [ ] [image 16:9] A kettle at dawn', '16:9'],
  ])('reads "%s"', (line, aspect) => {
    expect(findImageBriefs(`## Images\n\n${line}\n`)).toEqual([{ line, aspect, prompt: 'A kettle at dawn' }]);
  });

  it('takes a brief written without brackets, when it is under an images heading and names a shape', () => {
    for (const line of ['Image, 4:3: A kettle at dawn', '- Image (4:3): A kettle at dawn', '**Image 4:3** A kettle at dawn', '1. Image 1, 4x3 - A kettle at dawn']) {
      expect(findImageBriefs(`# Window\n\nWords.\n\n## Image\n\n${line}\n\n## Still to check\n\n- Image, 4:3: not this one`), line).toEqual([{ line, aspect: '4:3', prompt: 'A kettle at dawn' }]);
    }
    // Not outside such a section, and not a sentence that only starts with the word.
    expect(findImageBriefs('## Notes\n\nImage, 4:3: A kettle at dawn')).toEqual([]);
    expect(findImageBriefs('## Images\n\nImage quality matters more than size here.')).toEqual([]);
    // A bracketed brief in the same section is found once, in the order written.
    expect(findImageBriefs('## Images\n\n- [image 16:9] A wide kettle\n- Image, 1:1: A square kettle').map((b) => b.aspect)).toEqual(['16:9', '1:1']);
  });

  it('leaves alone a picture, a link and a marker with nothing after it', () => {
    expect(findImageBriefs('![image of a kettle](<./kettle.png>)\n- [Image credits](https://example.org/credits)\n- [image 4:3]\nSee the [image] above.')).toEqual([]);
  });
});

describe('work as it is saved', () => {
  const work = '# Kettles compared\n\nThree kettles.';

  it('takes off a code fence a model wrapped the whole piece in', () => {
    expect(tidyWork(`\`\`\`markdown\n${work}\n\`\`\``)).toBe(work);
    expect(tidyWork(`\`\`\`\n${work}\n\`\`\``)).toBe(work);
  });

  it('takes off a line of the model\'s own before the title', () => {
    expect(tidyWork(`Here is the revised draft:\n\n${work}`)).toBe(work);
    expect(tidyWork(`Sure, I have made both changes.\n\n${work}`)).toBe(work);
  });

  it('keeps an opening that is part of the work, and code inside it', () => {
    const summary = 'Three kettles were tried over a week.\n\n# Kettles compared\n\nMore.';
    expect(tidyWork(summary)).toBe(summary);
    const withCode = '# Page\n\n```html\n<p>Hi</p>\n```\n\nDone.';
    expect(tidyWork(withCode)).toBe(withCode);
  });

  it('finds a title that is a smaller heading or a bold first line, without the marks', () => {
    expect(titleOf('## Kettles **compared**\n\nBody', 'x')).toBe('Kettles compared');
    expect(titleOf('**Kettles compared**\n\nBody', 'x')).toBe('Kettles compared');
    expect(titleOf('Body first.\n\n## Needs approval\n\n- [send] x', 'compare three kettles')).toBe('Compare three kettles');
  });
});

describe('links that are the same page', () => {
  const page = 'https://example.org/guide';

  it.each([
    'http://example.org/guide',
    'https://www.example.org/guide',
    'https://example.org/guide/',
    'https://Example.org/Guide',
    'https://example.org/guide#prices',
    'https://example.org/guide#:~:text=kettles%20boil',
    'https://example.org/guide?utm_source=newsletter&utm_medium=email',
    'https://example.org/guide.',
    'https://example.org/guide**',
  ])('reads %s as the page it is', (link) => {
    expect(sameLink(link)).toBe(sameLink(page));
  });

  it('keeps apart two pages that differ where it matters', () => {
    expect(sameLink('https://example.org/guide?id=7')).not.toBe(sameLink('https://example.org/guide?id=8'));
    expect(sameLink('https://example.org/guide-2')).not.toBe(sameLink(page));
    expect(sameLink('https://shop.example.org/guide')).not.toBe(sameLink(page));
  });

  it('reads a link with brackets in it whole, inside Markdown and out', () => {
    const wiki = 'https://en.wikipedia.org/wiki/Unpacking_(video_game)';
    expect(linksIn(`It sold well ([wikipedia.org](${wiki})). See also ${wiki}.`)).toEqual([sameLink(wiki)]);
    expect(linksIn(`(see ${page})`)).toEqual([sameLink(page)]);
  });

  it('counts each page once, however many ways it is written', () => {
    expect(countSources(`${page} and http://www.example.org/guide/#top and [it](${page}?utm_source=x)`)).toBe(1);
  });
});

describe('a request, however it names who it is for', () => {
  const teams = (request: string) => {
    const reading = readRequest(request, gameStudio);
    return reading.ok ? (reading.route === 'default' ? 'every team' : reading.steps.map((step) => step.team).join(', ')) : `refused: ${reading.problem}`;
  };

  it.each([
    ['Ask Mara to look into wishlists.', 'research'],
    ['Sunniva, sketch a key image.', 'design'],
    ['Can research and design work together on a mood board?', 'research, design'],
    ['Research and strategy should look at pricing.', 'research, strategy'],
    ['Design, writing and operations should plan the launch.', 'design, writing, operations'],
    ['Could the dev team estimate a port?', 'development'],
    ['Write a tweet announcing the game.', 'writing'],
    ['Research finds comps. Then write the store page.', 'research, writing'],
    ['DESIGN MAKES A POSTER!!!', 'design'],
    ['1. Research finds comps\n2. Strategy picks a price', 'research, strategy'],
  ])('sends "%s" to %s', (request, expected) => {
    expect(teams(request)).toBe(expected);
  });

  it.each(['Should we add a hard mode?', 'I need a design for the operations manual.', 'Develop a pricing strategy for the sequel.', 'Build a launch plan.'])(
    'sends "%s" to every team, since no team is plainly named',
    (request) => {
      expect(teams(request)).toBe('every team');
    },
  );

  it('does not take a team\'s name in passing for a second team', () => {
    expect(teams('Research looks into level design, then design makes a concept.')).toBe('research, design');
    expect(teams('Design a logo that our research could use.')).toBe('design');
  });

  it('refuses a request too short for six teams to work from, and still takes a short one that names a team', () => {
    expect(teams('hi')).toContain('too short');
    expect(teams('test run')).toContain('too short');
    expect(teams('Design: logo')).toBe('design');
  });

  it('gives a team named at the end of a hand-off the whole request, not the team before\'s task', () => {
    const reading = readRequest('Player Research looks into what players enjoy, then hand that to Strategy.', gameStudio);
    expect(reading.ok && reading.steps[1]?.task).toContain('Player Research looks into what players enjoy');
  });
});

describe('a reply that is cut short after it searched', () => {
  const found = [{ query: 'kettles', found: [{ url: 'https://kettles.example/guide', title: 'A guide to kettles' }] }];
  const base = { model: 'm', system: 's', prompt: 'Write it.', maxOutputTokens: 100, who: { team: 'research', member: 'Ada', phase: 'draft' as const } };

  function twoTries(first: Partial<ModelReply>) {
    const asked: Parameters<MeteredCall>[0][] = [];
    const call: MeteredCall = (request) => {
      asked.push(request);
      const reply = asked.length === 1 ? { text: 'Kettles boil', inputTokens: 1, outputTokens: 1, cutShort: true, ...first } : { text: 'Kettles boil water.', inputTokens: 1, outputTokens: 1 };
      return Promise.resolve(reply);
    };
    return { asked, run: (request: Parameters<MeteredCall>[0]) => withSecondTry(call)(request) };
  }

  it('lets the second try make only the searches the first left, and tells it what was found', async () => {
    const { asked, run } = twoTries({ searches: found, searchesCharged: 2 });
    const reply = await run({ ...base, search: { maxUses: 3 } });
    expect(asked[1]?.search).toEqual({ maxUses: 1 });
    expect(asked[1]?.prompt).toContain('You have 1 search left');
    expect(asked[1]?.prompt).toContain('A guide to kettles: https://kettles.example/guide');
    expect(asked[1]?.prompt).toContain('Kettles boil');
    expect(reply.searchesCharged).toBe(2);
  });

  it('lets the second try make none when the first used them all', async () => {
    const { asked, run } = twoTries({ searches: found, searchesCharged: 3 });
    await run({ ...base, search: { maxUses: 3 } });
    expect(asked[1]?.search).toBeUndefined();
    expect(asked[1]?.prompt).toContain('You have no searches left');
  });

  it('asks again as before when the reply could not search', async () => {
    const { asked, run } = twoTries({});
    await run(base);
    expect(asked[1]).toEqual({ ...base, maxOutputTokens: 200 });
  });
});

describe('a request written under "Needs approval" with no marker', () => {
  it('is still a request: to spend when it names a sum, to send otherwise', () => {
    const work = '# Sign\n\nThree options.\n\n## Needs approval\n\n- Colette sends the three sign options to the café for sign-off.\n- Pay an illustrator $40 for a chalk drawing.\n- [send] Post it on the devlog\n\n## Notes\n\n- This is a note, not a request.';
    expect(findProposals(work)).toEqual([
      { kind: 'send', what: 'Post it on the devlog' },
      { kind: 'send', what: 'Colette sends the three sign options to the café for sign-off.' },
      { kind: 'spend', what: 'Pay an illustrator $40 for a chalk drawing.', usd: 40 },
    ]);
  });

  it('is a request to spend when it starts by saying so, even with no sum yet', () => {
    const work = '## Needs approval\n\n- Spend, amount to be set by Finance: developer time for the first playable.\n- Spending on tester incentives, if the policy allows.\n- Send: tester outreach messages.';
    expect(findProposals(work)).toEqual([
      { kind: 'spend', what: 'Spend, amount to be set by Finance: developer time for the first playable.' },
      { kind: 'spend', what: 'Spending on tester incentives, if the policy allows.' },
      { kind: 'send', what: 'Send: tester outreach messages.' },
    ]);
  });

  it('is not made out of "none", a kind it does not know, or the parts of a marked request', () => {
    expect(findProposals('## Needs approval\n\n- None.')).toEqual([]);
    expect(findProposals('## Needs approval\n\n- [hold] Decide on the test later.')).toEqual([]);
    expect(findProposals('## Needs approval\n\n- [send] The client: confirm these lines\n  - "our very first newsletter"\n  - "the bakery on the corner"')).toEqual([{ kind: 'send', what: 'The client: confirm these lines' }]);
  });

  it('is not looked for outside that section', () => {
    expect(findProposals('## Plan\n\n- Send the draft to the café.\n- Spend $40 on chalk.')).toEqual([]);
  });
});
