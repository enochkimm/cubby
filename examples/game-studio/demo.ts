import type { Script } from '#cubby';

/**
 * The demo run for this company: one request, and what each team member says along the way.
 *
 * Only the words are scripted. The engine still reads the request, runs each team in order,
 * checks the house rules and the cost caps, and saves the work. The request names no team,
 * so it follows the default route, and the script is written so the run shows each part of
 * the engine at least once:
 *
 *   Player Research  the draft has one source where two are required, so code sends it back
 *   Strategy         the checker approves, and the work ends with the required "Call:" line
 *   Design           the work carries an image brief (images are off in the demo)
 *   Writing          a banned word in the draft, then the front desk sends the work back once
 *   Development      the reviewer finds a bug in the code, and the work says it has not been run
 *   Operations       the checker asks for changes, and the team asks to spend and to send
 *   Front Desk       grades every team's work, and writes the summary at the end
 *
 * The research text makes only general claims and links to real pages, but it was written for
 * this demo. It is not research.
 */
export const label = 'Should our next game be a mail-sorting puzzle?';

export const request =
  'Is a short, cosy puzzle game about sorting mail in a village post office worth making as our next game? ' +
  'If it is, what would it take to announce it?';

export const script: Script = {
  // Player Research

  'research/Mara/plan': `Kofi: Find out how players and writers describe cosy games and short puzzle games, and what they say they want from them.`,

  'research/Kofi/part': `What people say they come for is the tone. Cosy games are described as emphasising non-violence and relaxation, often with open-ended goals that leave room for self-expression (https://en.wikipedia.org/wiki/Cozy_game).

The examples people name are small. A Short Hike comes up often: one park, explored at your own pace (https://en.wikipedia.org/wiki/A_Short_Hike).

Puzzle games are described as testing logic, pattern recognition and working out a sequence (https://en.wikipedia.org/wiki/Puzzle_video_game).

I did not find anything on how long people want one sitting to last.`,

  'research/Mara/draft': `# What players want from a short cosy puzzle game

**How sure we are.** Fairly sure about the tone, from how the genre is defined. Not sure about session length: nothing found.

## Findings

- The genre is defined by non-violence and relaxation, not by difficulty (https://en.wikipedia.org/wiki/Cozy_game).
- The examples people name are small and complete: one place, explored at the player's own pace.
- Puzzles fit when they are short and carry no penalty for failing.

## Not known

How long our own players want a sitting to last. That needs a playtest.`,

  'research/Quill/review': `VERDICT: revise
1. Says who? The second and third findings have no source. Link the example game and the definition of the puzzle genre.
2. "Puzzles fit when they are short" is our inference. Mark it as a hypothesis.`,

  'research/Mara/revise': `# What players want from a short cosy puzzle game

**How sure we are.** Fairly sure about the tone, which comes from how the genre is defined. The points about puzzles are our own inferences. Session length is not known.

## Findings

- The genre is defined by non-violence and relaxation, often with open-ended goals. Evidence: a reference definition. https://en.wikipedia.org/wiki/Cozy_game
- A commonly named example, A Short Hike, is one small park explored at the player's own pace. Evidence: one example, not a survey. https://en.wikipedia.org/wiki/A_Short_Hike
- Puzzle games test logic, pattern recognition and working out a sequence. Evidence: a reference definition. https://en.wikipedia.org/wiki/Puzzle_video_game

## Hypotheses, not findings

1. Puzzles of a few minutes each let a sitting end anywhere.
2. No timers and no fail states keep the tone.
3. A visible end makes finishing feel achievable.

## Not known

How long our own players want a sitting to last. Nothing was found. It needs a playtest.`,

  'front-desk/Noor/grade:research': `GRADE: pass
1. Answers the question it could answer.
2. Sourced, and the guesses are marked as guesses.
Next: Strategy.`,

  // Strategy

  'strategy/Bram/plan': `Anouk: Rough out what a game this size costs us in weeks of work, as a range, and what would have to be true for it to be worth it.`,

  'strategy/Anouk/part': `No sales figures were handed to us, so this is cost only.

Scope: twelve puzzles, one room, four of us.
- Low: 12 weeks (1 week a puzzle, art reused across puzzles).
- High: 20 weeks (new art per puzzle, 2 rounds of playtest fixes).

So 12 to 20 weeks, which is 48 to 80 person-weeks.

It is worth it only if we would be content with a small game. Nothing in the research says how many people would buy it.`,

  'strategy/Bram/draft': `# Should we make the mail-sorting game?

Call: go

## Why

- It fits what the research says the genre is for: low pressure, small and complete.
- It is small enough for four people: 12 to 20 weeks.
- The idea can be tested cheaply before most of that is spent.

## The plan

1. Build two puzzles and playtest them. Two weeks. This answers the open question about how long a sitting should be.
2. If people finish both and want a third, build the rest.
3. If they do not, stop. We will have spent two weeks.

## What we do not know

Demand. Research found nothing on how many people would buy this, and we have not guessed.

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

You asked whether a short cosy puzzle game about sorting mail is worth making, and what announcing it would take.

1. **Player Research:** the genre is about low pressure and small, complete games. How long a sitting should be is not known.
2. **Strategy:** go, starting with a two-week test of two puzzles. Demand is unknown.
3. **Design:** one room at dusk, with the mail sack as the progress bar. An image brief is written; no image was made.
4. **Writing:** an announcement is drafted. Nothing is published.
5. **Development:** the test is about six working days of building. The code is a draft and has not been run.
6. **Operations:** the test as six steps, ten working days.

**Waiting for you:** the playtest invitation, $40 for a key image, and publishing the announcement.`,
};
