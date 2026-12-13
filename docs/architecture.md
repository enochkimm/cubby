# How cubby fits together

cubby has two halves that share one thing. The **engine** runs a request through a company's teams and writes down everything that happens as a stream of events. The **website** draws an office from the same company file and plays an event stream back. Neither knows about the other: the engine never draws, and the site never decides what a team does.

```mermaid
flowchart TD
  company["company.ts<br/>teams, members, rules, route, budget"]
  request["a request, in plain words"]

  subgraph engine["Engine (src/)"]
    read["request/read.ts<br/>which teams the request names,<br/>in what order, no model call"]
    job["job/run.ts<br/>one stage at a time"]
    team["team/run.ts<br/>lead splits, teammates do parts,<br/>checker reviews, lead revises"]
    desk["job/coordinator.ts<br/>front desk chooses the teams when none<br/>is named, grades, sends back once,<br/>writes the summary"]
    rules["rules/check.ts<br/>banned words, required sources,<br/>required phrases"]
    meter["cost/meter.ts<br/>prices each call at its most,<br/>refuses one that would pass a cap"]
    gate["approvals/gate.ts<br/>a real run needs a person's yes"]
  end

  subgraph seams["Seams: real, or a stand-in in tests and demos"]
    model["Model<br/>Anthropic API, or a script"]
    images["ImageMaker (optional)<br/>Higgsfield API"]
    store["Store<br/>files in workspace/, or memory"]
  end

  events(["event stream<br/>speaking, reviewed, graded, work-saved,<br/>handed-off, cost, approval-asked ..."])

  subgraph outputs["Who listens"]
    terminal["terminal<br/>cli/render.ts"]
    recording["recording<br/>site/public/runs/*.json"]
    browser["office in the browser<br/>replay/state.ts, office/"]
  end

  company --> read
  request --> read
  read --> job
  gate --> job
  job --> team
  job --> desk
  team --> rules
  team --> meter
  desk --> meter
  meter --> model
  job --> images
  job --> store
  job --> events
  events --> terminal
  events --> recording
  recording --> browser
  events --> browser
  company --> browser
```

## What to know before changing anything

**The order of work is code, not conversation.** `team/run.ts` and `job/run.ts` call members in a fixed order. Members never call each other and have no tools, so a job cannot loop, cannot reach outside the system, and has a known maximum number of model calls before it starts.

**Calls are made one at a time.** `cost/meter.ts` counts a call's input tokens, adds its full output allowance, prices that at the model's list price, and refuses the call if the total could pass the per-job or monthly cap. That is only a hard cap because no two calls are in flight together. Running teams in parallel would make it a soft one. Teams that share a stage (Design, Writing and Development, by default) start from the same hand-off but still take turns.

**Searching is the model's, and checking the sources is cubby's.** A member marked `searchesWeb` may search while writing. The search runs on Anthropic's side inside the one call, so the engine still makes one call at a time and never fetches a page itself. `search/ledger.ts` keeps the job's count of searches and every page they returned, and `rules/check.ts` uses it: a source counts only if a search returned it. The model adapter builds the links from the API's own record of which page each claim came from, so a link in the work was not typed by the model.

**A reply that runs out of room gets one more try.** A model that thinks before it writes spends the thinking from the same allowance as the reply, so a reply can be cut short, or never start. The model adapter returns such a reply marked as cut short, so the meter still counts what it cost, and `model/room.ts` asks once more with twice the allowance, through the meter again. If that is cut short too the job fails and says so, since half a document saved as finished work would be worse.

**A rule that code can check is checked in code.** The prompt tells a team the house rules; `rules/check.ts` decides whether the work passes. Work that still breaks a rule after one revision is saved as blocked and not handed on, whatever the checker or the coordinator said about it.

**Three seams keep the engine testable.** `Model`, `ImageMaker` and `Store` are interfaces. A real run uses the Anthropic API, optionally the Higgsfield API, and files on disk. The demo uses a scripted model and no images. Tests use stand-ins for all three, so they run without a network and assert on exactly what was asked of each.

**The front desk is a team in the config and a role in the engine.** A team of kind `front-desk` is never a stop on a route. Its one member grades each team's finished work (`grade`), and the lead of a team whose work is sent back rewrites it once (`redo`). A request that names its teams is routed by `request/read.ts` without a model, so the reading can be shown before anything is spent. One that names none begins with the coordinator choosing which teams it needs (`route`): one small call, counted in the job's cost like any other. The choice can only narrow the default route, never add to it or reorder it, and a reply that names no team that exists sends the request to every team, as a company without a front desk always does.

**Everything the site shows comes from events.** `site/src/replay/state.ts` is a pure function from the previous state and one event to the next state. A recording being replayed and a run the local app is making both feed it, so the office behaves the same for both, and its behaviour is tested without a browser.

**The local app is a small server beside the same site.** `cubby app` (`npm start`) serves the built site from `127.0.0.1` and adds an API under `/api/`: save a key, start a run, follow it as a stream of events, list and read the runs kept in the workspace. The engine runs in that process, not in the browser, so the key never reaches the page. `local/guard.ts` refuses any request that does not come from the app's own page: the Host must be the app's own address, a cross-site request is turned away, and every call but the first carries a code made fresh at each start. `local/keys.ts` can write a key to `.env` and has no function that reads one back. The local app adds one tag to the page it serves. The page looks for that tag before it asks for anything; on the public site the tag is absent, so the page asks for nothing and shows recordings only.

**The office is built from the company file.** `site/src/office/layout.ts` turns teams and members into rooms, places and doors, and gives the front desk a counter in a lobby in place of a room. What is in a room comes from the scene for its kind of team in `scenes.ts`: which furniture, on which patches of floor, and where each member stands. Every kind has its own scene. Walks are not drawn by hand. `walk.ts` finds each one on the floor plan: a straight line where nothing is in the way, and otherwise the shortest way round over a fine grid of the squares a figure fits on, straightened afterwards. Tests check, for every kind of room and teams of one to five, that no one stands on a patch with furniture on it, that no two people overlap, and that a walk between any two places a member goes keeps clear of every piece of furniture. Two people can still pass through each other. A room's furniture comes from its team's `kind`; a member's face comes from their name. Nothing about the office is stored.

## Where money can be spent

| What | Where | What stops it |
| --- | --- | --- |
| A model call | `src/model/anthropic.ts`, `src/model/openai.ts` | The run approval, then the caps in `cost/meter.ts` before every call |
| An image | `src/images/higgsfield.ts` | Off without `HF_CREDENTIALS`; the same caps before every image; two per piece of work |
| A recording for the site | `scripts/record.ts --real` | `--yes` for model calls, and `--images <how many>` separately for images |
| A run from the local app | `src/local/runs.ts` | Only on the person's own computer and key; one at a time, started by the Start button, inside a limit they set for it (never above the monthly cap) and the monthly cap itself |

**An estimate is not a cap.** `cost/estimate.ts` guesses what a job will cost with each model, from the tokens six recorded runs used, so a person can choose a limit and a model before starting. Nothing is held to it. What holds is `cost/meter.ts`, which checks every call against the limit before it is made. The same file guesses how long a job will take, from how long teams took in fourteen real runs with one model. The page shows that guess before a run, and during one a clock that counts the real time and reworks the time left as each team finishes (`site/src/replay/timing.ts`). A replay shows no clock, because it goes at the pace the visitor picks; it says how long the job took when it was made.

Anything else a team wants to spend or send is a line of text in its work, turned into a pending approval. cubby has no code that carries one out.
