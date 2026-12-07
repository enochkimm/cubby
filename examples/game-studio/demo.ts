import type { Script } from '#cubby';

/**
 * The demo run for this company: one request, and what each team member says along the way.
 *
 * Only the words are scripted. The engine still reads the request, runs each team in order,
 * checks the house rules and the cost caps, and saves the files. The script is written so
 * that the run shows each of those at least once:
 *
 *   Player Research  the first draft has one source where the rules ask for two, so code
 *                    sends it back, and the checker also asks for changes
 *   Design           the checker approves the draft as it is, and the team asks to spend money
 *   Community        the draft uses a banned word, and the team asks to publish something
 *
 * The research text makes only general claims and links to real pages, but it was written for
 * this demo. It is not research.
 */
export const request =
  'Research looks into what players enjoy about short cosy puzzle games, ' +
  'then design turns the findings into a one-page concept for our next game, ' +
  'then community drafts the announcement post for the devlog.';

export const script: Script = {
  // Player Research

  'research/Mara/plan': `Ito: Look at what defines the cosy genre and which short games players point to as good examples.
Pell: Look at how puzzle games work and what that suggests for keeping a session short and low-pressure.`,

  'research/Ito/part': `Cosy games are defined more by tone than by mechanics. They emphasise non-violence and relaxation, and often have open-ended goals that leave room for self-expression (https://en.wikipedia.org/wiki/Cozy_game).

The examples people name tend to be small. A Short Hike is a common one: a single park, explored at the player's own pace (https://en.wikipedia.org/wiki/A_Short_Hike).

Takeaway: low pressure and a small, complete world seem to matter more than the amount of content.`,

  'research/Pell/part': `Puzzle games test problem-solving: logic, pattern recognition, working out a sequence (https://en.wikipedia.org/wiki/Puzzle_video_game).

For a short cosy game that suggests three things to try:
1. Puzzles that take a few minutes each, so a session can end anywhere.
2. No timers and no fail states, to match the genre's low-pressure tone.
3. A visible end, so finishing feels achievable.

These follow from how the genres are defined. They are hypotheses for a playtest, not measured results.`,

  'research/Mara/draft': `# What players enjoy about short cosy puzzle games

**Summary.** Players come to cosy games for the tone, and stay when the game is small enough to finish.

## Findings

- The genre is defined by non-violence and relaxation rather than challenge (https://en.wikipedia.org/wiki/Cozy_game).
- The examples players name are small and complete: one place, explored at their own pace.
- Puzzles suit the genre when they are short and carry no penalty for failing.

## What we do not know

How long our own players want a session to last. That needs a playtest.`,

  'research/Quill/review': `VERDICT: revise
1. The second and third findings have no source. Link the example game and the definition of the puzzle genre.
2. Say plainly that the points about puzzles are hypotheses to test, not results.`,

  'research/Mara/revise': `# What players enjoy about short cosy puzzle games

**Summary.** Players come to cosy games for the tone, and the examples they name are small enough to finish. The points about puzzles below are hypotheses for a playtest, not results.

## Findings

- The genre is defined by non-violence and relaxation rather than challenge, often with open-ended goals. Source: https://en.wikipedia.org/wiki/Cozy_game
- A commonly named example, A Short Hike, is one small park explored at the player's own pace. Source: https://en.wikipedia.org/wiki/A_Short_Hike
- Puzzle games test logic, pattern recognition and working out a sequence. Source: https://en.wikipedia.org/wiki/Puzzle_video_game

## Hypotheses to test

1. Puzzles that take a few minutes each let a session end anywhere.
2. No timers and no fail states keep the low-pressure tone.
3. A visible end makes finishing feel achievable.

## What we do not know

How long our own players want a session to last. That needs a playtest.`,

  // Design

  'design/Bram/plan': `Sunniva: Propose the core puzzle loop, built on the three hypotheses from research.
Odile: Propose the setting, and how the player sees the end coming.`,

  'design/Sunniva/part': `Core loop: sorting mail. Each puzzle is one wall of pigeonholes. Letters arrive with partial addresses ("the house after the baker's", "two doors from the Okafors"), and the player works out where each one belongs.

One wall takes three to five minutes. There is no timer. A letter in the wrong pigeonhole is not a failure: it comes back the next morning with a note. Twelve walls make the whole game.`,

  'design/Odile/part': `Setting: a one-room village post office, over twelve evenings.

The player always knows how far along they are. The mail sack on the counter empties as letters are sorted, and a wall calendar counts down the evenings left.

Mood to explore: lamplight, paper, rain on the window. I would want two concept sketches before we commit to that, which means paying an illustrator.`,

  'design/Bram/draft': `# Concept: The Sorting Room (working title)

**In one line.** Sort a village's mail into the right pigeonholes, over twelve quiet evenings.

## Why this

Player Research found that the genre is about low pressure, and that the examples players name are small and complete. Their three hypotheses shape the design directly.

## The game

- **Loop.** Each evening is one wall of pigeonholes. Letters carry partial addresses, and the player works out where each belongs. Three to five minutes a wall.
- **No pressure.** No timer. A misplaced letter comes back the next morning with a note; nothing is lost.
- **A visible end.** The mail sack empties and a calendar counts down twelve evenings.

## Open question

Is three to five minutes right? Playtest with the first two walls before building the rest.

## Needs approval

- [spend $40] Two concept sketches of the post office from a freelance illustrator, to settle the art direction before production`,

  'design/Teo/review': `VERDICT: approve
The concept uses all three research hypotheses, fits a team of four, and promises no date, price or platform.`,

  // Community

  'community/Wren/plan': `Kofi: Draft the announcement for the devlog: what the game is and why we are making it.
Anouk: Write the short version for social posts, and list what we must not promise yet.`,

  'community/Kofi/part': `Draft: We are making a small puzzle game about sorting mail. Over twelve evenings in a village post office, you work out where each letter belongs. No timers, nothing to lose.

Why: we like games you can finish, and we wanted one that feels like a quiet job done well.

It is early. We have a concept and two puzzles to test.`,

  'community/Anouk/part': `Short version: "Our next game: twelve quiet evenings sorting a village's mail. More soon."

Not to promise yet: a release date, a price, or platforms.

The concept still needs its playtest, so we should not describe the length of a puzzle as settled.`,

  'community/Wren/draft': `# Announcing our next game: The Sorting Room

We are making a small puzzle game about sorting mail.

Over twelve evenings in a village post office, you work out where each letter belongs. There are no timers and nothing to lose, just one addictive wall of pigeonholes after another.

It is early. We have a concept and the first two puzzles, and we will share more once people have played them.

*The Sorting Room is a working title.*

## Needs approval

- [send] Publish this post on the studio's public devlog`,

  'community/Dax/review': `VERDICT: revise
1. "One wall after another" undersells the calm pace the concept is built on. Describe an evening instead.
2. Say that the length of a puzzle is still being tested.`,

  'community/Wren/revise': `# Announcing our next game: The Sorting Room

We are making a small puzzle game about sorting mail.

Over twelve evenings in a village post office, you work out where each letter belongs. There are no timers and nothing to lose. An evening is one wall of pigeonholes, and you can stop after any of them.

It is early. We have a concept and the first two puzzles, and we are still testing how long an evening should take. We will share more once people have played them.

*The Sorting Room is a working title.*

## Needs approval

- [send] Publish this post on the studio's public devlog`,
};
