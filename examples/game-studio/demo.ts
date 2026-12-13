import type { Script } from '#cubby';

/**
 * The demo run for this company: one request, and what each team member says along the way.
 *
 * Only the words are scripted. The engine still reads the request, runs each team in order,
 * checks the house rules and the cost caps, and saves the work. The request names no team,
 * so it follows the default route, and the script is written so the run shows each part of
 * the engine at least once:
 *
 *   Player Research  the draft has one source where two are required, so code sends it back,
 *                    and the checker asks for sources, a base rate and the findings kept apart
 *   Strategy         the checker approves, and the work ends with the required "Call:" line
 *   Design           the work carries an image brief (images are off in the demo)
 *   Writing          a banned word in the draft, then the front desk sends the work back once
 *   Development      the reviewer finds a bug in the code, and the work says it has not been run
 *   Operations       the checker asks for changes, and the team asks to spend and to send
 *   Front Desk       grades every team's work, and writes the summary at the end
 *
 * The research text was written by hand for this demo. Its figures were read from the pages it
 * links to in December 2026, and each says where it came from and how far to trust it.
 */
export const label = 'Should our next game be a mail-sorting puzzle?';

export const request =
  'Is a short, cozy puzzle game about sorting mail in a village post office worth making as our next game? ' +
  'If it is, what would it take to announce it?';

export const script: Script = {
  // Front Desk. The request names no team, so Noor reads it and chooses who it needs.

  'front-desk/Noor/route': `TEAMS: ALL
WHY: It asks whether to make the game and what announcing it would take, so every team has a part.`,

  // Player Research

  'research/Mara/plan': `Kofi: Find games like this one that have already shipped, how they sold, how crowded the shelf is now, and what players and critics say about games this short.`,

  'research/Kofi/part': `Two close relatives, both tidy-things-away puzzle games from independent studios, each reached about a million copies.

- Unpacking sold 100,000 copies in its first ten days (https://gamedeveloper.com/business/-i-unpacking-i-topped-100k-sales-in-10-days) and more than a million within a year (https://www.vgchartz.com/article/455363/unpacking-sales-top-1-million-units/).
- A Little to the Left reached 999,999 copies by its first anniversary, according to its publisher (https://www.gonintendo.com/contents/28825-a-little-to-the-left-breaks-1-million-units-sold).

The shelf is filling fast. Games released on Steam with the Cozy tag: 97 in 2022, 156 in 2023, 382 in 2024, 632 in 2025, and 1,041 by late September 2026. The same count says about one cozy game in nine reaches 1,000 reviews (https://www.steampageanalyzer.com/blog/cozy-games-steam-2026-niche-report). A second count gives similar numbers (https://www.pcgamer.com/games/life-sim/are-we-in-the-cozy-gaming-gold-rush-era-cozy-has-grown-over-250-percent-on-steam-and-200-percent-in-my-inbox-since-2024/).

On length: A Short Hike is short enough that reviewers remarked on it. It was widely praised and won the top prize at the 2020 Independent Games Festival, and some reviewers still marked it down for its length (https://en.wikipedia.org/wiki/A_Short_Hike).

I found no figures for a mail or post office game, and nothing on how long people want one sitting to last.`,

  'research/Mara/draft': `# Is there an audience for a short, cozy sorting game?

**Short answer.** Yes, there is a proven audience for this kind of game. The risk is being noticed, not whether anyone wants it.

## What we found

- Two games built on the same pleasure, putting things where they belong, each sold about a million copies. Unpacking did it in a year (https://www.vgchartz.com/article/455363/unpacking-sales-top-1-million-units/).
- The shelf is crowded and getting more so. Cozy releases on Steam have grown every year since 2022.
- Short is not a problem by itself. A Short Hike is very short and won the biggest prize in independent games.

## What we do not know

How long our own players want a sitting to last. That needs a playtest.`,

  'research/Quill/review': `VERDICT: revise
1. Says who? Only the first finding has a source. The crowding and the prize each need a link, and the crowding needs its numbers.
2. "About a million" hides that the second game's figure comes from its own publisher. Say so.
3. Two hits are not a market. Say what the base rate is for a game with this tag, or say we could not find it.
4. Keep what we found apart from what we think it means for us.`,

  'research/Mara/revise': `# Is there an audience for a short, cozy sorting game?

**Short answer.** Yes. People have bought this kind of game in large numbers, twice. The risk is being noticed on a shelf that has grown tenfold in four years, and most games on it stay small.

**How sure we are.** Sure about the two sales figures and the release counts, which are published. Less sure what they mean for us: two hits are examples, not a forecast. We found nothing about a mail or post office game.

## What we found

1. **The pleasure sells.** Unpacking, a game about putting belongings away, sold 100,000 copies in ten days and over a million within a year. Evidence: the developer's own announcements, reported by trade press: [Game Developer, December 2021](https://gamedeveloper.com/business/-i-unpacking-i-topped-100k-sales-in-10-days) and [VGChartz, November 2022](https://www.vgchartz.com/article/455363/unpacking-sales-top-1-million-units/)
2. **It was not a one-off.** A Little to the Left, a tidying puzzle game from the independent studio Max Inferno, reached 999,999 copies by its first anniversary. Evidence: the publisher's press release, so treat it as their claim: [the publisher's release, carried by GoNintendo](https://www.gonintendo.com/contents/28825-a-little-to-the-left-breaks-1-million-units-sold)
3. **The shelf is crowded.** Games released on Steam with the Cozy tag: 97 in 2022, 156 in 2023, 382 in 2024, 632 in 2025, and 1,041 by 27 September 2026. Part of that is relabelling: more games now use the word. Evidence: a count of Steam's store, with a second count that broadly agrees: [Steam Page Analyzer's 2026 report on cozy games](https://www.steampageanalyzer.com/blog/cozy-games-steam-2026-niche-report) and [PC Gamer's count](https://www.pcgamer.com/games/life-sim/are-we-in-the-cozy-gaming-gold-rush-era-cozy-has-grown-over-250-percent-on-steam-and-200-percent-in-my-inbox-since-2024/)
4. **Most stay small.** In that count, about one cozy game in nine reached 1,000 reviews. That is the base rate to plan against, not the two hits above. Evidence: the same count, [Steam Page Analyzer's 2026 report on cozy games](https://www.steampageanalyzer.com/blog/cozy-games-steam-2026-niche-report)
5. **Short is accepted, with a cost.** A Short Hike is short enough that reviewers remarked on it. It was widely praised and won the top prize at the 2020 Independent Games Festival, and some reviewers still criticised its length. Evidence: one well-known example, [Wikipedia on A Short Hike](https://en.wikipedia.org/wiki/A_Short_Hike)

## What we think it means

These are our reading, not findings.

1. The idea does not need proving. Standing out does. A post office is a setting neither hit has used.
2. Plan for the one-in-nine case being the good outcome, and size the game so the usual outcome does not hurt us.
3. If the game is short, say so on the store page and price it to match. The complaints about short games are about surprise.

## What we do not know

- How long our players want one sitting to last. Nothing found. It needs a playtest.
- Whether a mail-sorting theme draws people in or reads as work. Nothing found.
- Sales for the many cozy games that did not announce a number. The published figures are the successes.`,

  'front-desk/Noor/grade:research': `GRADE: pass
1. Answers the question asked, and says what it could not answer.
2. Every finding has a source and says how strong it is. The reading is kept apart from the findings.
Next: Strategy.`,

  // Strategy

  'strategy/Bram/plan': `Anouk: Rough out what a game this size costs us in weeks of work, as a range, and what would have to be true for it to be worth it.`,

  'strategy/Anouk/part': `Cost first, since that is the part we control.

Scope: twelve puzzles, one room, four of us.
- Low: 12 weeks (1 week a puzzle, art reused across puzzles).
- High: 20 weeks (new art per puzzle, 2 rounds of playtest fixes).

So 12 to 20 weeks, which is 48 to 80 person-weeks.

On the other side, research gives a base rate and not a forecast: about one cozy game in nine reaches 1,000 reviews, and the two million-sellers are the exceptions. I have not turned that into a sales number, because we have no price and no wishlist count to turn it with.

It is worth it only if a small result would not hurt us.`,

  'strategy/Bram/draft': `# Should we make the mail-sorting game?

Call: go

## Why

- People buy this kind of game. Research found two close relatives that each sold about a million copies.
- Most games on that shelf stay small, about eight in nine, so we size it for a small result: four people, 12 to 20 weeks.
- A post office is a setting neither of those games used, which is our way to be noticed.
- The idea can be tested cheaply before most of the time is spent.

## The plan

1. Build two puzzles and playtest them. Two weeks. This answers the open question about how long a sitting should be.
2. If people finish both and want a third, build the rest.
3. If they do not, stop. We will have spent two weeks.

## What we do not know

Demand for this game. Research found a base rate for the genre and nothing about a mail-sorting game, and we have not guessed a number.

## Not our advice to give

Pricing it, and any contract with a store, needs an accountant and someone who reads store agreements. This is not that advice.`,

  'strategy/Elke/review': `VERDICT: approve
The two-week test caps the downside, the range is honest, and demand is stated as unknown rather than assumed. The one cost not listed is music and sound. Worth adding to the estimate later; it does not change the call.`,

  'front-desk/Noor/grade:strategy': `GRADE: pass
1. Clear call, with reasons.
2. Says what is not known and who to ask.
Next: Design and Writing, both from this.`,

  // Design

  'design/Sunniva/plan': `Ito: Write the brief for one key image of the post office that sets the look of the whole game.`,

  'design/Ito/part': `One room. Evening. A wall of wooden pigeonholes, most empty, a few holding letters. A mail sack on the counter, half full. One lamp. Rain on the window. Paper textures, warm light, no people, no text.`,

  'design/Sunniva/draft': `# The look of The Sorting Room

**What you will see.** One small room at the end of the day: a wall of wooden pigeonholes, a counter, a mail sack, a single lamp, rain on the window. Everything you need is in one view.

## Why it looks like this

- **One room.** Research found that the games people name are small and complete. The whole game is this room.
- **Warm and dim.** The genre is about relaxation. Lamplight says the day's rush is over.
- **The sack empties.** It is the progress bar. You always know how much is left.

## Palette

Lamp yellow, wood brown, envelope cream, and one dark blue for the window.

## Images

- [image 4:3] A one-room village post office at dusk: a wall of wooden pigeonholes holding a few letters, a half-full mail sack on the counter, one warm lamp, rain on the window, paper textures, no people, no text`,

  'design/Odile/review': `VERDICT: approve
On brief, uncrowded, and nothing in it is borrowed from a real brand or game. The sack as the progress bar follows directly from Strategy's plan.`,

  'front-desk/Noor/grade:design': `GRADE: pass
1. Specific: one room, one image, four colours.
2. Follows the research and the plan.
Next: Writing.`,

  // Writing

  'writing/Pell/draft': `# Announcing The Sorting Room

We're making a small game about sorting mail.

It's evening in a village post office. There's a wall of pigeonholes and a sack of letters. You work out where each one goes. No timer. Nothing to lose. Just one addictive puzzle after another.

It's early. We have the idea and the first two puzzles. More soon.

*The Sorting Room is a working title.*`,

  'writing/Ines/review': `VERDICT: revise
1. "One puzzle after another" is the opposite of what Design described. Say you can stop after any of them.
2. Cut "Just". The sentence is stronger without it.`,

  'writing/Pell/revise': `# Announcing The Sorting Room

We're making a small game about sorting mail.

It's evening in a village post office. There's a wall of pigeonholes and a sack of letters. You work out where each one goes. No timer. Nothing to lose. You can stop after any puzzle.

It's early. We have the idea and the first two puzzles. More soon.

*The Sorting Room is a working title.*`,

  'front-desk/Noor/grade:writing': `GRADE: redo
1. "More soon" is not specific. Say what happens next: the first two puzzles get playtested.
2. Say that the game may change after that. Strategy's plan allows for stopping.`,

  'writing/Pell/redo': `# Announcing The Sorting Room

We're making a small game about sorting mail.

It's evening in a village post office. There's a wall of pigeonholes and a sack of letters. You work out where each one goes. No timer. Nothing to lose. You can stop after any puzzle.

It's early. We have the idea and the first two puzzles. Next, we're going to watch people play them. What we learn may change the game, and we'll say so here if it does.

*The Sorting Room is a working title.*`,

  // Development

  'development/Idris/plan': `Petra: Write the smallest data format for one puzzle, and the function that says whether the mail is sorted.`,

  'development/Petra/part': `One puzzle is a list of letters and a list of pigeonholes.

\`\`\`ts
type Puzzle = { letters: { id: string; street: string }[]; holes: { street: string; holds: string[] }[] };

function isSorted(puzzle: Puzzle): boolean {
  return puzzle.letters.every((letter, i) => puzzle.holes[i].holds.includes(letter.id));
}
\`\`\`

A letter is in the right place when its pigeonhole holds it.`,

  'development/Idris/draft': `# Building the two-week test

Status: not run

## What we would build

Two puzzles, in the browser, with no accounts and nothing saved. That is enough to answer Strategy's question: do people finish both and want a third.

## The one piece of logic

\`\`\`ts
type Puzzle = { letters: { id: string; street: string }[]; holes: { street: string; holds: string[] }[] };

function isSorted(puzzle: Puzzle): boolean {
  return puzzle.letters.every((letter, i) => puzzle.holes[i].holds.includes(letter.id));
}
\`\`\`

## What it would take

About six working days for one developer: two for the board, two for dragging letters, two for the two puzzles themselves.

## Left out on purpose

Sound, saving progress, and any puzzle past the second.`,

  'development/Soren/review': `VERDICT: revise
1. \`isSorted\` matches letter 3 to pigeonhole 3 by position. A puzzle with more letters than pigeonholes reads past the end of the list and throws. Match on street instead.
2. Say what "six working days" assumes: one developer who has used the drag library before.`,

  'development/Idris/revise': `# Building the two-week test

Status: not run

## What we would build

Two puzzles, in the browser, with no accounts and nothing saved. That is enough to answer Strategy's question: do people finish both and want a third.

## The one piece of logic

\`\`\`ts
type Puzzle = { letters: { id: string; street: string }[]; holes: { street: string; holds: string[] }[] };

// A letter is sorted when the pigeonhole for its street holds it.
function isSorted(puzzle: Puzzle): boolean {
  return puzzle.letters.every((letter) => {
    const hole = puzzle.holes.find((h) => h.street === letter.street);
    return hole !== undefined && hole.holds.includes(letter.id);
  });
}
\`\`\`

The first version matched letters to pigeonholes by position, which broke when a puzzle had more letters than pigeonholes. The reviewer caught it.

## What it would take

About six working days, assuming one developer who has used the drag library before: two for the board, two for dragging letters, two for the two puzzles themselves.

## Left out on purpose

Sound, saving progress, and any puzzle past the second.`,

  'front-desk/Noor/grade:development': `GRADE: pass
1. Answers what building the test would take, with the days broken down.
2. The code is marked as not run, and the bug the reviewer found is fixed and explained.`,

  // Operations

  'operations/Tomas/plan': `Yuki: Lay out the two-week test as dates-free steps with a budget line for anything that costs money.`,

  'operations/Yuki/part': `| Step | Days | Cost |
|---|---|---|
| Build puzzle 1 | 4 | $0 |
| Build puzzle 2 | 4 | $0 |
| Playtest with 5 people | 1 | $0 |
| Read notes, decide | 1 | $0 |
| Key image from an illustrator, if we go ahead | - | $40 |

Total: 10 working days, $40 if we go ahead.`,

  'operations/Tomas/draft': `# The two-week test, step by step

1. Build puzzle 1. Owner: the two of us who build.
2. Build puzzle 2. Owner: the same two.
3. Find five people to play. Owner: whoever runs the playtest.
4. Run the playtest. Owner: the same person.
5. Decide: build the rest, or stop. Owner: all four.
6. If we go on, announce it. Owner: whoever posts for the studio.

Ten working days. No spending until step 5.

## Needs approval

- [spend $40] One key image of the post office from a freelance illustrator, only if step 5 says go
- [send] Publish the announcement from Writing on the studio's devlog, only after step 5`,

  'operations/Halima/review': `VERDICT: revise
1. Step 3 cannot be followed as written. Say where the five people come from, and that inviting them means contacting people outside the studio.
2. Step 5 has no rule for deciding. Use Strategy's: did they finish both and want a third?`,

  'operations/Tomas/revise': `# The two-week test, step by step

1. Build puzzle 1. Owner: the two of us who build.
2. Build puzzle 2. Owner: the same two.
3. Invite five people from our own mailing list to play. Owner: whoever runs the playtest. This contacts people outside the studio, so the invitation is a draft until it is approved.
4. Run the playtest. Owner: the same person.
5. Decide, using Strategy's test: did they finish both puzzles and want a third? If yes, build the rest. If no, stop. Owner: all four.
6. If we go on, announce it. Owner: whoever posts for the studio.

Ten working days. No spending until step 5.

## Needs approval

- [send] Email a playtest invitation to five people on the studio's mailing list
- [spend $40] One key image of the post office from a freelance illustrator, only if step 5 says go
- [send] Publish the announcement from Writing on the studio's devlog, only after step 5`,

  'front-desk/Noor/grade:operations': `GRADE: pass
1. Every step has an owner and can be followed.
2. Everything that spends or contacts anyone is waiting for approval.
That is the last team.`,

  'front-desk/Noor/summary': `# Summary: is the mail-sorting game worth making?

**The answer: yes, as a small game.** Run a two-week test of two puzzles before committing to the rest.

## Why

- **People buy this kind of game.** Two close relatives each sold about a million copies. *Player Research*
- **Most games like it stay small.** The shelf has grown tenfold since 2022 and about one cozy game in nine does well, so the plan is sized for a small result. *Player Research, Strategy*
- **We can afford to find out.** The whole game is four people for 12 to 20 weeks. The test is ten working days, about six of them building. *Strategy, Operations, Development*

## What is ready

- **Design:** the look of the game, one room at dusk with the mail sack as the progress bar, and a brief for a key image. No image has been made.
- **Writing:** the announcement, drafted. Nothing is published.
- **Development:** a plan and code for the test. The code is a draft and has not been run.
- **Operations:** the test laid out as six steps.

## What we do not know

- How long a sitting should be, and whether a mail theme draws people in or reads as work. The test is how we find out.
- Demand for this game. Nobody has guessed a sales number.

## Waiting for you

1. Send the playtest invitation.
2. Spend $40 on a key image, only if the test says go.
3. Publish the announcement, only after the test.`,
};
