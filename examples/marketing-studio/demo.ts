import type { Script } from '#cubby';

/**
 * The demo run for this company: one request, and what each team member says along the way.
 *
 * Only the words are scripted. The engine still reads the request, runs each team in order,
 * checks the house rules and the cost caps, and saves the work. The request names two teams,
 * so only those two work, in that order:
 *
 *   Insight     three members; the checker approves, and the work has the links it needs
 *   Copy        a banned word in the draft, so code sends it back; the team asks to send
 *   Front Desk  grades both teams' work, and writes the summary at the end
 *
 * The findings make only general claims and link to real pages, but they were written for
 * this demo. They are not research.
 */
export const label = 'What should a bakery\'s first newsletter say?';

export const request =
  'Insight looks into what brings people back to a neighbourhood bakery, ' +
  'then copy drafts three subject lines and an opening paragraph for the bakery\'s first newsletter.';

export const script: Script = {
  // Insight

  'research/Amara/plan': `Felix: Find what is generally said about why customers return to a small shop, and what a newsletter is for.`,

  'research/Felix/part': `Three things, all general:

Keeping the customers a business already has is treated as its own job, separate from finding new ones (https://en.wikipedia.org/wiki/Customer_retention).

Shops often reward repeat visits directly, with a card or a scheme (https://en.wikipedia.org/wiki/Loyalty_program).

A newsletter is a regular, expected message to people who asked for it, which is different from an advert (https://en.wikipedia.org/wiki/Newsletter).

I found nothing specific to bakeries, and nothing about this bakery's own regulars.`,

  'research/Amara/draft': `# What brings people back to a neighbourhood bakery

**How sure we are.** Sure about the general points, which come from reference definitions. Nothing here is specific to this bakery. What its own regulars value is not known.

## Found

- Keeping existing customers is its own discipline, separate from winning new ones. Evidence: a reference definition. https://en.wikipedia.org/wiki/Customer_retention
- Rewarding repeat visits is a common, direct way to do it. Evidence: a reference definition. https://en.wikipedia.org/wiki/Loyalty_program
- A newsletter is a regular message people have asked to receive. Evidence: a reference definition. https://en.wikipedia.org/wiki/Newsletter

## Our guesses, not findings

1. For a bakery, "regular" means something small and weekly: what is baking, and when it comes out.
2. The newsletter should sound like the person behind the counter.

## Not known

What this bakery's regulars come for. Ask ten of them at the till before the second issue.`,

  'research/Priya/review': `VERDICT: approve
Each finding has a link and says how strong it is. The guesses are marked as guesses.`,

  'front-desk/Greta/grade:research': `GRADE: pass
Answers the request, says what is not known, and every claim is linked. Copy is next.`,

  // Copy

  'writing/Imani/plan': `Rafa: Write three subject lines for the first issue, short enough to read on a phone, and mark your favourite.`,

  'writing/Rafa/part': `1. Fresh from the oven, guaranteed
2. What's baking this week
3. Tuesday's loaf, and when it comes out

Favourite: 3. It says what you get and when.`,

  'writing/Imani/draft': `# First newsletter: subject lines and opening

## Subject lines

1. Fresh from the oven, guaranteed
2. What's baking this week
3. Tuesday's loaf, and when it comes out (our pick)

## Opening paragraph

Hello from behind the counter. Once a week we'll tell you what's baking, when it comes out of the oven, and anything new we're trying. That's all. If you'd rather not hear from us, the link at the bottom stops it.

## Needs approval

- [send] Send the first issue to the bakery's mailing list, once the owner has approved the wording`,

  'writing/Colette/review': `VERDICT: revise
1. Line 1 makes a promise the bakery cannot keep on a busy Saturday. Replace it.
2. Say in the opening who is writing. "Behind the counter" is good; add a name slot for the owner.`,

  'writing/Imani/revise': `# First newsletter: subject lines and opening

## Subject lines

1. Still warm at eight
2. What's baking this week
3. Tuesday's loaf, and when it comes out (our pick)

## Opening paragraph

Hello from behind the counter. It's [owner's name]. Once a week we'll tell you what's baking, when it comes out of the oven, and anything new we're trying. That's all. If you'd rather not hear from us, the link at the bottom stops it.

## Needs approval

- [send] Send the first issue to the bakery's mailing list, once the owner has approved the wording`,

  'front-desk/Greta/grade:writing': `GRADE: pass
Three lines and an opening, as asked, in the bakery's voice. Nothing promised that cannot be kept.`,

  'front-desk/Greta/summary': `# Summary: the bakery's first newsletter

**The answer: the first issue is drafted, and nothing has been sent.** Our pick for the subject line is "Tuesday's loaf, and when it comes out".

## Why

- **A newsletter is a regular message people asked for.** So the opening promises one thing a week: what is baking, and when it comes out of the oven. *Insight, Copy*
- **It should sound like the person behind the counter.** That is Insight's guess, not a finding, and the opening is written that way. *Insight, Copy*

## What is ready

- **Insight:** three general findings, each with a link, and two guesses marked as guesses.
- **Copy:** three subject lines and an opening paragraph, with a slot for your name. The first draft broke a house rule and was corrected before it was saved.

## What we do not know

What this bakery's own regulars come for. Nothing found was specific to bakeries.

## Waiting for you

1. Put your name in the opening.
2. Approve sending the first issue to the mailing list.
3. Ask ten regulars at the till what they come for, before the second issue.

*I sent this only to Insight and Copy, the teams the request named. Strategy, Creative, Digital and Production were not needed.*`,
};
