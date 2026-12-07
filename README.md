# cubby

A small company of AI teams. You describe a company in one file (its teams, who is on them, its house rules) and cubby runs it: teams take a request written in plain words, split the work, check each other's work, and hand the result to the next team.

> **Status.** The engine and a terminal demo are here. The website with the 3D office is the next stage. Real runs are covered by tests that use a stand-in for the model; they have not yet been run against the live API.

## Try it

```sh
git clone https://github.com/enochkimm/cubby.git
cd cubby
npm install && npm run demo
```

This needs Node 22.18 or newer, and nothing else: no account, no key. The demo's replies are scripted, and it says so on screen and in every file it saves. Everything except the words is the real engine: it reads the request, runs each team in order, checks the house rules and the cost caps, asks for approval, and saves the work.

```text
  1  Player Research
     Mara        lead     split the work
     Ito         member   finished a piece, 68 words
     Pell        member   finished a piece, 75 words
     Mara        lead     wrote the draft, 94 words
     house rule  broken by the draft, so it goes back to the lead
                 Has 1 source link and needs at least 2.
     Quill       checker  asked for 2 changes
     Mara        lead     revised the draft, 150 words
     saved       work/research/2026-12-06-what-players-enjoy-about-short-cosy-puzzle-games.md
     handed to   Design
```

## Run it for real

1. Copy `.env.example` to `.env` and put your Anthropic API key after `ANTHROPIC_API_KEY=`. The file is ignored by git.
2. Give a request that names teams in order:

```sh
npm run cubby -- run "Research looks into what players enjoy about short puzzle games, then design makes a one-page concept"
```

cubby shows how it read the request and the most the job can spend, and starts only when you say yes. The defaults are deliberately low: the cheapest current model, at most $0.25 per job and $5 per month.

```sh
npm run cubby -- costs        # this month's spending against the caps
npm run cubby -- approvals    # what teams have asked a person to approve
```

## Define your own company

A company is one TypeScript file. Copy [`examples/game-studio/company.ts`](examples/game-studio/company.ts), change it, and point cubby at it with `--company path/to/company.ts`.

```ts
import { defineCompany } from '#cubby';

export default defineCompany({
  name: 'Quiet Kettle Games',
  about: 'A small studio that makes short, calm puzzle games.',
  teams: [
    {
      id: 'research',
      name: 'Player Research',
      does: 'Finds out what players enjoy, and says how sure it is.',
      members: [
        { name: 'Mara', role: 'lead', focus: 'Short, honest summaries.' },
        { name: 'Ito', role: 'member', focus: 'Genres and comparable games.' },
        { name: 'Quill', role: 'checker', focus: 'Whether every claim has a source.' },
      ],
    },
    // more teams
  ],
  rules: [
    { kind: 'banned-words', words: ['addictive'], why: 'We never sell our games as compulsive.' },
    { kind: 'required-sources', atLeast: 2, teams: ['research'], why: 'A reader has to be able to check it.' },
    { kind: 'guideline', text: 'Never promise a release date.' },
  ],
  budget: { perJobUsd: 0.25, perMonthUsd: 5 },
});
```

Each team needs one lead, one checker, and at least one other member. A mistake in the file is reported in plain words, all problems at once.

## How it behaves

**Requests.** A request names teams in the order they should work: "Research looks into X, then design makes a concept." Team names are often everyday words, so a name counts as naming the team only at the start of a sentence, after a word like "then", after a hand-off phrase like "hand it to", or when followed by "team". Reading a request uses no model call, and the reading is shown before anything runs.

**Teams.** The lead splits the work, each teammate does a piece, the lead writes the draft, the checker reviews it, and the lead revises. The order is fixed in code, so a team cannot loop.

**House rules.** `banned-words` and `required-sources` are checked in code, not just mentioned in a prompt. A draft that breaks one goes back to the lead whatever the checker said. If the revision still breaks it, the work is saved, marked blocked, and not handed to the next team. `required-sources` proves that links were given, not that they are true. A `guideline` is told to the team and the checker but cannot be verified by code.

**Cost caps.** Before each model call, its worst-case cost is checked against the per-job and monthly caps. A call that could pass either is not made, and the job stops with the finished work kept. Every call is logged to `costs.jsonl`.

**Approvals.** A real job does not start until a person approves the spend. Teams have no tools that reach outside the system; when their work calls for buying or sending something, they ask, and the request waits for a person. cubby records the decision and leaves carrying it out to you.

**Files.** Everything a team produces is a plain file under `workspace/`, which git ignores: the work as Markdown, a record of each job, the cost log, and the approvals.

## Where things are

| To see | Open |
| --- | --- |
| how a request is read into steps | [`src/request/read.ts`](src/request/read.ts) |
| how a team runs | [`src/team/run.ts`](src/team/run.ts) |
| what a team is told | [`src/team/prompts.ts`](src/team/prompts.ts) |
| where a house rule is enforced | [`src/rules/check.ts`](src/rules/check.ts) |
| how work is handed from team to team | [`src/job/run.ts`](src/job/run.ts) |
| where the cost caps are checked | [`src/cost/meter.ts`](src/cost/meter.ts) |
| the approval gate | [`src/approvals/gate.ts`](src/approvals/gate.ts) |
| the only place a real model is called | [`src/model/anthropic.ts`](src/model/anthropic.ts) |

## Development

```sh
npm run check    # lint, typecheck and tests
```

The code is strict TypeScript that Node runs directly, so there is no build step for the engine. Tests use stand-ins for the model and never touch the network.

## License

[MIT](LICENSE)
