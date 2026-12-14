# cubby

**[See it running: hellocubby.vercel.app](https://hellocubby.vercel.app)**

![The cubby office during a run. The view is close on the research team in its library while the coordinator comes in to grade their work. It pulls back over six rooms, each laid out differently, as she carries the work down the corridor, then closes in on the Strategy team gathering and starting work round its table](docs/office.gif)

A small company of AI teams. You describe a company in one file and cubby runs it: a front desk takes a request written in plain words and sends it round the teams, each team splits the work and checks its own, the front desk grades what comes back, and the result is handed to the next team.

The website replays recorded runs in a 3D office built from the company file. It is a static site: visitors never trigger a model call, and it needs no server and no key.

> **Status.** The site replays six runs written by real models, recorded on 14 December 2026. Each is a different kind of job, and each is labelled with the model that wrote it: two that take every team on Claude Sonnet 5.5, two on Opus 5.5, one on Fable 5.2 and one on Haiku 5.5. In three of the six the research teams searched the web, and a house rule held the links in their work to pages those searches returned. Three have generated pictures, four in all. All six end by asking a person's leave to send or spend something. The words and pictures are as the runs made them. One line from each run is shown beside it before it is played. That line is copied from the recording, and a test fails if it is not found there. Two scripted demos, written by hand and labelled so, are still built with the site; the list offers one only for a company that has no run a model wrote.
>
> These replaced an earlier six, which were all on Haiku and gave the teams little to work from. Seven new requests were tried once on Haiku and then recorded. One of the seven, a pricing question, came back with thin sources and no clear answer, and was left off the site as the weakest. The trial found four faults that were fixed before recording: a request for every team that the front desk narrowed to three, approval requests filed where nothing asks for approval, a picture brief written in a form that was not recognised, and a request to spend that was listed as one to send. The trial runs are not on the site. Earlier recordings had found others: a reply that spent its whole allowance thinking, a source read as two pages because it was cited as both `http` and `https`, and a picture request missed because it was written in bold.
>
> One of Quiet Kettle Games' requests was also run on four models (Claude Haiku 5.5, Sonnet 5.5, Opus 5.5 and Fable 5.2, recorded on 13 December 2026). The list offers it once, with a button for each model saying what that run took and cost. Each model was run once, so some of the difference between them is chance. The request was reworded twice before these runs, after trial runs on Haiku came back thin, and the teams' instructions were changed once, after a trial handed back a post full of blanks. Those trials are not on the site.

## Try it

```sh
git clone https://github.com/enochkimm/cubby.git
cd cubby
npm install && npm run demo
```

This needs Node 22.18 or newer, and nothing else: no account, no key. The demo's replies are scripted, and it says so on screen and in every file it saves. Everything except the words is the real engine: it reads the request, runs each team in order, checks the house rules and the cost caps, asks for approval, and saves the work.

```text
  4  Writing
     Pell        lead     wrote the draft, 68 words
     house rule  broken by the draft, so it goes back to the lead
                 Uses "addictive", which is not allowed.
     Ines        checker  asked for 2 changes
     Pell        lead     revised the draft, 68 words
     Noor        desk     graded it: redo, sent back once
     Pell        lead     reworked it, 74 words
     saved       work/writing/2026-12-06-announcing-the-sorting-room.md
     handed to   Operations  by Noor
```

## Run it on your computer

```sh
npm install && npm start
```

`npm start` builds the site and opens it in your browser, served from your own machine at `http://127.0.0.1:4321`. It is the same office as the public site, with one more button: **Start a request**.

1. The first time, it asks for an Anthropic API key. The key is checked with Anthropic, which costs nothing, and one that is refused is not saved. A good one is saved in `.env` in the cubby folder, a file git ignores, and is never shown again. Putting it in `.env` by hand works too. An OpenAI key can be used in its place, with a caution: see [Another provider's models](#another-providers-models-not-yet-run-for-real).
2. Pick a company, type a request or choose one of the suggestions, and press Start. Before anything runs, the form says which teams will take the request and about how long that takes (a team is usually done in about a minute, so six teams are about seven), and lets you set three things:
   - **A spending limit** for this job, $0.25 unless you change it, from $0.05 up to the company's limit for a month. The job is stopped before it could pass it.
   - **A model.** Each is listed with a guess at what this request would cost with it, and the form picks the most capable one that fits your limit until you pick one yourself. Choosing one that is over the limit is allowed, and the form says the job will probably stop part-way.
   - **Pictures**, none unless you ask. Asking for some needs a [Higgsfield](https://higgsfield.ai) key, which the form takes and saves the same way as the first key.
3. The office plays the run as it happens, with a clock that counts the time so far and a guess at the time left. When it ends, the finished work opens from the same card, and the card shows what the job cost and what that was made of: the model, its web searches, and any pictures.
4. Every run is kept in `workspace/` on your computer and listed under "Your runs" the next time you open the page. Nothing you run is sent to the public site.

When a run fails for a reason outside it, the page and the terminal say what happened and what to do in plain words: the key was not accepted, the account has no credit, Anthropic is busy, the connection is down. What the provider actually said is kept underneath for a bug report. [`src/trouble/plain.ts`](src/trouble/plain.ts) is the whole list.

The local app is built to be safe to leave running:

- It listens only on your own machine (`127.0.0.1`), so nothing else on the network can reach it.
- It answers only its own page. Each start makes a new random code that the page sends with every request, and a request from any other website is refused.
- A key can be saved through it and never read back. The page is told only whether a key is there.
- Runs start one at a time, each inside the cost caps, and only when someone presses Start.

The public site has no such button. It replays recorded runs and makes no connection to any model.

## Run it from the command line

1. Copy `.env.example` to `.env` and put your Anthropic API key after `ANTHROPIC_API_KEY=`. The file is ignored by git.
2. Give it a request. Name teams to choose who works on it and in what order, or name none and the front desk chooses the teams it needs:

```sh
npm run cubby -- run "Research looks into what players enjoy about short puzzle games, then design makes a one-page concept"
npm run cubby -- run "Is a short puzzle game about a lighthouse worth making?"
```

cubby shows how it read the request and the most the job can spend, and starts only when you say yes. The defaults are deliberately low: the cheapest current model, at most $0.25 per job and $5 per month.

```sh
npm run cubby -- costs        # this month's spending against the caps
npm run cubby -- approvals    # what teams have asked a person to approve
```

### Web search

In a real run the two researchers search the web, using [Anthropic's search tool](https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool), so research rests on pages that were found and read. Nothing needs setting up beyond the key above.

- A reply may make at most three searches and a job at most eight. Each costs $0.01, and the pages it returns are read by the model as input, which is paid for too. Both count against the per-job and monthly caps.
- The link after a claim is not written by the model. The API says which page each claim came from, and cubby places the link from that.
- The rule that research needs sources then accepts only pages a search returned, or links given in the request. A link to any other page sends the work back, and blocks it if it is still there after revision.
- Who searches is set in the company file, with `searchesWeb: true` on a member. Only those members search, and only while writing.

How much a search adds to the input is not known until its pages arrive, so the check made before a searching call uses a guess (15,000 tokens a search). That makes the caps slightly less exact for those calls than for the rest. The scripted demo does not search.

Web search is covered by tests that use stand-ins for the API. It has not yet been run against the live one.

### Images (optional)

The Design team's visual designer writes a brief for any picture the work needs. With no more set up than above, the brief stays in the work as text. To have briefs turned into pictures, put a [Higgsfield](https://higgsfield.ai) API key in `.env` as `HF_CREDENTIALS=key-id:key-secret`. Then, in a real run:

- each picture is checked against the per-job and monthly caps before it is made, and skipped if it would not fit;
- at most two pictures are made for one piece of work;
- the picture is downloaded and saved beside the work. Nothing saved links back to where it was generated.

The API does not report what a picture cost, so cubby counts each at an expected price: $0.10 unless you set `CUBBY_IMAGE_USD`. Check that figure against Higgsfield's pricing for the quality and size in use (medium, 1k) before relying on the caps for images.

### Another provider's models (not yet run for real)

cubby can also ask OpenAI's models, with the same cost caps, searches and house rules. Prices are listed for `gpt-6-luna`, `gpt-6.1-terra`, `gpt-6.2-sol` and `gpt-6.3-astra`.

- **In the local app:** the Start form has a switch between Anthropic and OpenAI above the list of models. Each maker has a key of its own, and either key alone is enough to start. An OpenAI key is asked for, checked with OpenAI by a call that costs nothing, and saved in `.env` the same way an Anthropic one is.
- **From the command line:** a company file names its model. One whose name starts `gpt-` is OpenAI's, and the run uses `OPENAI_API_KEY` from `.env`.

This has been tested against a stand-in for OpenAI's API built from its documentation and its SDK's types, and has never been run with a real key. The Start form says so beside OpenAI's models. Treat the first real run as the test: one team, the cheapest model, a low spending limit. Then compare what cubby says it cost with what OpenAI's usage page shows. The estimates beside OpenAI's models come from what runs with Claude Haiku used, so they are rougher than the ones for Claude. The recordings on the website were all written by Anthropic's models.

## Define your own company

A company is one TypeScript file. Copy one of the examples, change it, and point cubby at it with `--company path/to/company.ts`.

| Example | What it shows | Its demo |
| --- | --- | --- |
| [`examples/game-studio`](examples/game-studio/company.ts) | The standard teams with one renamed. Its demo request names no team, so the front desk chooses, and for this request it chooses all six. | `npm run demo` |
| [`examples/marketing-studio`](examples/marketing-studio/company.ts) | Every team restaffed and five renamed, for a studio that works for local shops. Its demo request names two teams. | `npm run demo -- marketing-studio` |

A name and a line about the company are enough. That gives it the seven standard teams, their rules, and the default route:

```ts
import { defineCompany } from '#cubby';

export default defineCompany({
  name: 'Quiet Kettle Games',
  about: 'A small studio that makes short, calm puzzle games. It writes plainly and never oversells.',
  bannedWords: ['addictive', 'guaranteed'],
});
```

| Team | Members | What it does |
| --- | --- | --- |
| Front Desk | Noor | Routes every request, grades each finished piece, writes the owner's summary. Does none of the teams' work. |
| Research | Mara, Kofi, Quill | Finds out what is true. Every claim gets a link and a word on how strong the evidence is. |
| Strategy | Bram, Anouk, Elke | Turns findings into a plan that ends in a call: go, maybe or no. |
| Design | Sunniva, Ito, Odile | Describes what things look like, and writes the brief for any image. |
| Writing | Pell, Ines | Drafts the words. Never sends or publishes. |
| Development | Idris, Petra, Soren | Plans the build and writes the code, as a draft. It cannot run or ship anything, and its work has to say so. |
| Operations | Tomas, Yuki, Halima | Turns plans into steps. Anything that spends or contacts someone waits for approval. |

On every team the first member listed is the lead and the last is the checker. Rename, reword, restaff or drop any team, or write your own from scratch:

```ts
import { defineCompany, standardTeams } from '#cubby';

export default defineCompany({
  name: 'Quiet Kettle Games',
  about: 'A small studio that makes short, calm puzzle games.',
  teams: standardTeams({
    research: { name: 'Player Research', does: 'Finds out what players enjoy, and says how sure it is.' },
    writing: {
      members: [
        { name: 'Pell', title: 'Writer', personality: 'Conversational. Short sentences, no jargon.' },
        { name: 'Ines', title: 'Editor', personality: 'Blunt but kind. Cuts anything that cannot be backed up.' },
      ],
    },
    operations: false,
  }),
  rules: [{ kind: 'guideline', text: 'Never promise a release date.' }],
  budget: { perJobUsd: 0.25, perMonthUsd: 5 },
});
```

A team can be any size from one person up. A mistake in the file is reported in plain words, all problems at once.

## How it behaves

**Requests.** A request that names teams follows the order it names: "Research looks into X, then design makes a concept." Team names are often everyday words, so a name counts as naming the team only at the start of a sentence, after a word like "then", after a hand-off phrase like "hand it to", or when followed by "team". A request that names no team is read by the front desk first, which chooses the teams it needs from the company's default route: Research, then Strategy, then Design, Writing and Development from the same hand-off, then Operations. That choice is one small model call at the start of the job. It can leave teams out and cannot add or reorder them, and if the reply cannot be read the request goes to every team. A request that names its teams is read without a model, and the reading is shown before anything runs.

A team can also be named by naming someone on it ("Ask Mara to..."), by joining it to one already named ("research and strategy"), or by a verb that leaves no doubt when it opens a sentence ("Write a tweet" goes to the writers). A request of one or two words that names no team is turned away before anything is spent.

**Reading what a model wrote.** cubby asks for a few things in a set form: the lead's split, the checker's verdict, the front desk's grade, a request to spend or send, a brief for a picture. A model does not always keep to the form, so each is read loosely (bold, numbered lists, a line of its own first, a table), and where a reply still cannot be read the safe answer is taken: the work gets another pass, everyone gets a piece, nothing is counted as approved. [`test/any-spelling.test.ts`](test/any-spelling.test.ts) lists the spellings that are covered.

**Teams.** The lead splits the work, each teammate does a piece, the lead writes the draft, the checker reviews it, and the lead revises. A team of two skips the split, and a team of one works alone. The order is fixed in code, so a team cannot loop.

**The front desk.** After a team's checker is done, the coordinator grades the work against the same four questions every time: does it answer the request, is it specific, are its claims sourced, does it follow the house rules. Weak work goes back to the lead once, with the fixes wanted. When the job ends the coordinator writes the owner a report of at most 250 words: the answer in one sentence, the findings it rests on and which team each came from, what is ready and in what state, what is not known, and what is waiting for the owner. Routing itself is done in code, not by a model.

**House rules.** Banned words, required sources and required phrases are checked in code, not just mentioned in a prompt. A draft that breaks one goes back to the lead whatever the checker said. If the revision still breaks it, the work is saved, marked blocked, and not handed to the next team. Out of the box, Research must give at least two links, Strategy must end with a line that starts `Call:`, and Development must mark its work `Status: not run`. Required sources proves that links were given, not that they are true. A `guideline` is told to the team and the checker but cannot be verified by code.

**Cost caps.** Before each model call, its worst-case cost is checked against the per-job and monthly caps. A call that could pass either is not made, and the job stops with the finished work kept. Images are checked the same way. Every call and every image is logged to `costs.jsonl`.

**Approvals.** A real job does not start until a person approves the spend. Teams have no tools that reach outside the system; when their work calls for buying or sending something, they ask, and the request waits for a person. cubby records the decision and leaves carrying it out to you.

**Files.** Everything a team produces is a plain file under `workspace/`, which git ignores: the work as Markdown with any pictures beside it, a record of each job, the cost log, and the approvals.

## Where things are

| To see | Open |
| --- | --- |
| the seven standard teams | [`src/company/template.ts`](src/company/template.ts) |
| how a request is read into steps | [`src/request/read.ts`](src/request/read.ts) |
| how a team runs | [`src/team/run.ts`](src/team/run.ts) |
| how the front desk grades and summarises | [`src/job/coordinator.ts`](src/job/coordinator.ts) |
| what a team is told | [`src/team/prompts.ts`](src/team/prompts.ts) |
| where a house rule is enforced | [`src/rules/check.ts`](src/rules/check.ts) |
| how work is handed from team to team | [`src/job/run.ts`](src/job/run.ts) |
| where the cost caps are checked | [`src/cost/meter.ts`](src/cost/meter.ts) |
| the approval gate | [`src/approvals/gate.ts`](src/approvals/gate.ts) |
| the only places a real model is called | [`src/model/anthropic.ts`](src/model/anthropic.ts), [`src/model/openai.ts`](src/model/openai.ts) |
| the only place an image is requested | [`src/images/higgsfield.ts`](src/images/higgsfield.ts) |
| the local app, and what it refuses | [`src/local/server.ts`](src/local/server.ts), [`src/local/guard.ts`](src/local/guard.ts) |

[`docs/architecture.md`](docs/architecture.md) has one diagram of how these fit together.

## The website

```sh
npm run site     # the site on your machine, with live reload
npm run build    # the static site, in dist/site
npm run record   # re-record the scripted demo the site replays
```

The site replays files in `site/public/runs/`.

- **It says what it is first.** The landing is one line, "An agency run by AI agents", and two buttons: take the tour, or watch a recorded run. The tour ends by asking which request to watch, and so does the second button, so the choice comes once a visitor knows what they are choosing.
- **The office is the company file.** Each working team has a room, in the order work reaches them. The front desk is a counter in the lobby, facing the rooms, since the coordinator belongs to no one team and visits them all.
- **Finished work has somewhere to go.** The lobby's back wall is a set of cubbies, one for each team. When a team saves a piece, a page flies to its cubby, and the front desk's page lists everything filed.
- **A guided tour** takes the camera to each room in the order work reaches it, while the coordinator walks the route with a page in hand. Each stop is two or three short sentences written from the company file. It moves only on Next and can be skipped at any stop.
- **A run is told as a story.** One sentence says what is happening this second ("Quill is checking the draft."). Under it is every step of the job, from the request to the summary, with the team that is working opened up to show the steps inside it. The view follows the action from room to room, and pulls back to the whole office when work is carried between them.
- **A look of its own.** cubby is named for the cubbies that work is filed in, and the page borrows from what goes in them: cards with a folder tab, the steps of a job as a routing slip with a box ticked at each stop, a memo's heading on every piece of work, and a small square in a team's colour wherever that team is pointed at. Headings are set in Zilla Slab and the rest in Hanken Grotesk, both bundled with the site under the Open Font License.
- **The finished work is one click away.** When a job ends, the first button on the card is "Read the finished work". It opens the summary, with every team's piece listed beside it to read through in order.
- **The tour does the talking.** Its card is the largest thing on the page while it runs. The panel beside it only says who is in the room, and the room buttons are put away.
- **Work shows.** While someone is working, small squares in their team's colour rise from them, and something in the room moves: the globe turns, text runs down the screens, paper feeds through the typewriter. Nobody walks through furniture. Each walk is worked out on the room's floor plan, round whatever is in the way.
- **Rooms answer the pointer.** The room under the pointer brightens and its edge swells a little, to show it can be opened.
- **On a phone** the office sits above the words. Swiping up or down scrolls the page, even from on top of the office; swiping sideways turns it. Every room button is named, since a finger cannot hover, and the tour's buttons stay within reach of a thumb. A tablet gets two columns under the office.
- **Sized to the screen.** Controls that sit on the office shrink with it, and buttons that start something are larger than those that only change the view. Name tags never drop below a size that can be read, and where two would cover each other one is lifted clear.
- **Names.** Everyone in the room being looked at wears a name tag, and so does whoever is working. Tags are the same size on screen however far away their owner is.
- **A replay says it is one.** The card's tab reads "Real run, replayed" or "Scripted demo", and the panel gives the date it was made and how long the job took then. A replay can be watched at two or four times its usual speed, and the people in the office walk faster to match.
- **The rest.** A run can be paused. Each kind of team has a room laid out for it and unlike the others: a library with a wall of books, a meeting room round one table, a studio with an easel and no desk, a study with a typewriter, a two-screen desk beside a row of racks, a packing room with a bench and a pallet. Each member has a face of their own. "How it works" explains the engine in six steps.
- **Nothing on the public site spends money.** It only replays recordings, and the browser is told to refuse any connection from the page to another address. Starting a request is for the copy on your own computer.

The office can be stopped with a button, and starts still for anyone whose system asks for reduced motion. [`docs/accessibility.md`](docs/accessibility.md) says what was checked and what was not.

```sh
npm run record -- --real --yes               # record each preset request with a real model
npm run record -- --real --yes --images 4    # the same, and make at most 4 images
npm run record -- --real --yes --only cafe-review --limit 2   # redo one run, by part of its id
npm run record -- --real --yes --images 5 --limit 9   # each with the model its entry names, spending at most $9 in all
npm run record -- --real --yes --model claude-sonnet-5-5 --limit 9   # all with one model
npm run try                                  # how a list of very different requests would be read. Free
npm run try -- --yes                         # run them with a real model, and say what became of each
npm run compare                              # one request, once with each model: what it would cost. Free
npm run compare -- --yes --limit 3           # run it, spending at most $3 in all
```

`npm run compare` records the same two-team request once with each model, cheapest first. The site lists the request once, under its company, with a button for each model: what it wrote, how long it took and what it cost. Each run may spend up to twice its estimate and no more than is left of the limit, and a model whose usual cost would not fit in what is left is not started.

Real recordings are made by hand, within the company's cost caps, and committed; that is what visitors see. A key in `.env` is not enough to make images: the number allowed has to be given each time. Pictures are copied into `site/public/runs/<recording>/`, so the site serves its own files. Nothing on the site can start a model call on anyone's money but the visitor's own.

It is set up to deploy on Vercel ([`vercel.json`](vercel.json)) in a way that spends as few deployments as possible:

- Only `main` deploys. Every other branch is switched off, so pushing work in progress creates nothing.
- A push to `main` is built only when a file the site is made from has changed since the last successful deployment ([`scripts/should-deploy.sh`](scripts/should-deploy.sh)). A skipped build still counts as a deployment on Vercel, so small changes are worth merging together.
- Work the teams save goes to `workspace/`, which git ignores, so saving work never causes a deployment.

Any static host works: `npm run build` writes the whole site to `dist/site`.

## Development

```sh
npm run check    # lint, typecheck and tests
npm run build    # the static site
```

The code is strict TypeScript. Node runs the engine directly, so only the site has a build step. Tests use stand-ins for the model and for the image service, and never touch the network.

## License

[MIT](LICENSE)
