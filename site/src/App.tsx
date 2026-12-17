import { useEffect, useMemo, useRef, useState } from 'react';
import type { Recording, RecordedWork, RunSummary } from '../../src/recording.ts';
import { HowItWorks, REPOSITORY } from './HowItWorks.tsx';
import { Requests } from './Requests.tsx';
import { localDay } from '../../src/time.ts';
import { minutesAndSeconds } from '../../src/words.ts';
import { modelName } from '../../src/cost/estimate.ts';
import { CostSplit } from './CostSplit.tsx';
import { RunClock } from './RunClock.tsx';
import { StartDialog } from './live/StartDialog.tsx';
import { useLiveRun } from './live/useLiveRun.ts';
import { pictureAddress, useLocal } from './local/session.ts';
import type { Local, Offer } from './local/session.ts';
import { Office } from './office/Office.tsx';
import { drawPortraits } from './office/portraits.ts';
import { RunPanel } from './panel/RunPanel.tsx';
import { TeamPage } from './panel/TeamPage.tsx';
import { directoryFor } from './panel/parts.tsx';
import { Reader } from './reader/Reader.tsx';
import { RunCard } from './RunCard.tsx';
import { roomToWatch } from './replay/narrate.ts';
import { SPEEDS, useReplay } from './replay/useReplay.ts';
import { TourCard } from './tour/TourCard.tsx';
import { tourFor } from './tour/stops.ts';

const RUNS = `${import.meta.env.BASE_URL}runs/`;

async function load<T>(file: string): Promise<T> {
  const response = await fetch(`${RUNS}${file}`);
  if (!response.ok) throw new Error(`Could not load ${file}.`);
  return (await response.json()) as T;
}

interface Runs {
  /** The runs that ship with the site. */
  runs: RunSummary[];
  recording: Recording | null;
  /** Loads a run: one that ships with the site, or one the local app keeps. */
  pick: (id: string, kept: 'with the site' | 'on this computer') => void;
  /** Puts a recording on the page that was not loaded from anywhere. */
  show: (recording: Recording) => void;
}

/** The runs a visitor can pick from, and the one they picked, loaded on demand. */
function useRuns(local: Local | null | undefined): Runs {
  const [runs, setRuns] = useState<RunSummary[]>([]);
  // What is on the page: a run to load from one of two places, or one put there as it is.
  const [picked, setPicked] = useState<{ id: string; kept: 'with the site' | 'on this computer' | 'as shown' } | null>(null);
  const [recording, setRecording] = useState<Recording | null>(null);

  useEffect(() => {
    void load<RunSummary[]>('index.json').then((list) => {
      setRuns(list);
      setPicked((current) => current ?? (list[0] ? { id: list[0].id, kept: 'with the site' } : null));
    });
  }, []);

  const read = local?.read;
  useEffect(() => {
    if (!picked || picked.kept === 'as shown') return;
    let current = true;
    const loading = picked.kept === 'on this computer' && read ? read(picked.id) : load<Recording>(`${picked.id}.json`);
    void loading.then((loaded) => {
      if (current) setRecording(loaded);
    });
    return () => {
      current = false;
    };
    // The local app's functions are made anew on every render and must not reload the run.
  }, [picked]);

  // A recording put on the page counts as the one picked, so the list of runs arriving
  // later does not replace it with the first example.
  const show = (shown: Recording) => {
    setPicked({ id: shown.summary.id, kept: 'as shown' });
    setRecording(shown);
  };
  return { runs, recording, pick: (id, kept) => setPicked({ id, kept }), show };
}

/**
 * A recording with nothing in it yet, for a run the local app has just started. It gives
 * the page the company to draw, and the run's events arrive as they happen.
 */
function blankFor(offer: Offer, id: string, request: string): Recording {
  const { company } = offer;
  const summary: RunSummary = { id, company: offer.id, companyName: company.name, label: request, request, source: { kind: 'model', model: company.model, recordedOn: localDay(new Date()) }, local: true };
  return { summary, company, events: [], work: [], assets: [], costs: [], approvals: [] } as unknown as Recording;
}

export function App() {
  // The local app, when this page is served by one. On the public site there is none.
  const local = useLocal();
  const { runs, recording, pick, show } = useRuns(local);
  // The run a visitor asked to watch, which starts playing as soon as it has loaded.
  const [wanted, setWanted] = useState<string | null>(null);
  // The blank recording of the run being followed as the local app makes it. The page is
  // live for as long as that blank is what it shows, so asking to play the run again keeps
  // the finished office on screen until the kept copy has loaded and takes its place.
  const [following, setFollowing] = useState<Recording | null>(null);
  // The form that starts a request, open on the request or, after a refused key, on the key.
  const [starting, setStarting] = useState<'request' | 'key' | null>(null);
  const follow = (offer: Offer, id: string, request: string) => {
    const blank = blankFor(offer, id, request);
    setFollowing(blank);
    show(blank);
  };

  // A run that was going when the page was opened is picked up where it is.
  const going = local?.session.running;
  useEffect(() => {
    const offer = going && local?.session.companies.find((o) => o.id === going.company);
    // It is shown with the model and the limit it was started with, which may not be the company's own.
    if (going && offer) follow({ ...offer, company: { ...offer.company, model: going.model, budget: { ...offer.company.budget, perJobUsd: going.limitUsd } } }, going.id, going.request);
    // Once, when the session opens.
  }, [going?.id]);

  if (local === undefined || !recording) return <p className="loading">Opening the office…</p>;
  const kept = local?.runs ?? [];
  const watch = (id: string) => {
    const onThisComputer = id === following?.summary.id || kept.some((run) => run.id === id);
    setWanted(id);
    pick(id, onThisComputer ? 'on this computer' : 'with the site');
  };
  const { summary } = recording;
  const live = recording === following;
  // Leaving a run that was just made puts the first example on the page, unplayed, which is
  // where the page opens. The run itself stays in the list of runs kept on this computer.
  const leave = () => {
    const first = runs[0];
    if (!first) return;
    setWanted(null);
    pick(first.id, 'with the site');
  };
  return (
    <>
      {/* A different run may be a different company, so everything on the page starts again. */}
      <Site
        key={`${summary.id}${live ? ' live' : ''}`}
        runs={[...kept, ...runs]}
        recording={recording}
        watch={watch}
        onLeave={leave}
        playAtOnce={!live && wanted === summary.id}
        onPlaying={() => setWanted(null)}
        local={local}
        live={live ? summary.id : null}
        onStart={local ? (on = 'request') => setStarting(on) : undefined}
      />
      {starting && local && (
        <StartDialog
          local={local}
          current={summary.company}
          forKey={starting === 'key'}
          onClose={() => setStarting(null)}
          onStarted={(id, offer, request) => follow(offer, id, request)}
        />
      )}
    </>
  );
}

/** A recording's date, 2026-12-11, as a visitor would say it: 11 December 2026. */
function dayInWords(day: string): string {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number);
  return new Date(year, month - 1, date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

interface SiteProps {
  runs: RunSummary[];
  recording: Recording;
  /** Loads another recording and plays it. */
  watch: (id: string) => void;
  /** Leaves a run that was just made, for the page as it first opens. */
  onLeave: () => void;
  /** True when this recording was loaded because the visitor asked to watch it. */
  playAtOnce: boolean;
  onPlaying: () => void;
  /** The local app, when the page is served by one. */
  local: Local | null;
  /** The id of this run, when the local app is making it now and the page is following along. */
  live: string | null;
  /** Opens the form that starts a request. Only the local app can start one. */
  onStart: ((on?: 'request' | 'key') => void) | undefined;
}

/**
 * The whole page: the office, and the cards that float over it. It shows one of two things,
 * a recorded run being replayed or a run the local app is making now, and both reach the
 * office the same way, as an OfficeState.
 */
function Site({ runs, recording, watch, onLeave, playAtOnce, onPlaying, local, live: liveId, onStart }: SiteProps) {
  const { company, summary } = recording;
  const replay = useReplay(recording.events);
  const live = useLiveRun(local, liveId, () => local?.refresh());
  const [team, setTeam] = useState<string | null>(null);
  // The piece of work open in the reader, by its file name.
  const [reading, setReading] = useState<string | null>(null);
  const [explaining, setExplaining] = useState(false);

  // The guided tour: which stop it is at, or null when it is not running.
  const stops = useMemo(() => tourFor(company), [company]);
  const [tour, setTour] = useState<number | null>(null);
  const stop = tour === null ? undefined : stops[tour];
  const startTour = () => {
    setTeam(null);
    setTour(0);
  };
  const endTour = () => setTour(null);
  // Escape leaves the tour, unless a dialog is open, which Escape closes first.
  useEffect(() => {
    if (tour === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('dialog[open]')) setTour(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tour]);
  const isLive = liveId !== null;
  const state = isLive ? live.state : replay.state;
  const texts = isLive ? live.work : recording.work;

  // Which room is on show. The tour chooses while it runs. During a run the view follows the
  // action, room to room, until the visitor chooses a room for themselves.
  const [follow, setFollow] = useState(true);
  const following = follow && state.status === 'running';
  const shown = stop ? stop.team : following ? roomToWatch(state) : team;

  // Where the row of rooms is wider than the screen, keep the room on show in sight. Only the
  // row itself is scrolled: the page stays where the visitor left it.
  const roomsBar = useRef<HTMLElement>(null);
  useEffect(() => {
    const bar = roomsBar.current;
    const chosen = bar?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!bar || !chosen || bar.scrollWidth <= bar.clientWidth) return;
    const offset = chosen.getBoundingClientRect().left - bar.getBoundingClientRect().left;
    const left = bar.scrollLeft + offset - (bar.clientWidth - chosen.offsetWidth) / 2;
    bar.scrollTo({ left, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [shown]);

  // The row fades at whichever edge has more rooms past it, so it has to know where it stands.
  const markEdges = (bar: HTMLElement) => {
    bar.toggleAttribute('data-more-left', bar.scrollLeft > 4);
    bar.toggleAttribute('data-more-right', bar.scrollLeft < bar.scrollWidth - bar.clientWidth - 4);
  };
  useEffect(() => {
    const bar = roomsBar.current;
    if (!bar) return;
    markEdges(bar);
    const watcher = new ResizeObserver(() => markEdges(bar));
    watcher.observe(bar);
    return () => watcher.disconnect();
    // The row is taken away during the tour and put back after it.
  }, [stop]);
  const choose = (id: string | null) => {
    setTour(null);
    setFollow(false);
    setTeam(id);
  };

  // Everyone's picture, drawn once per company after the page is up.
  const [portraits, setPortraits] = useState<Record<string, string>>({});
  useEffect(() => setPortraits(drawPortraits(company)), [company]);
  const directory = useMemo(() => directoryFor(company, portraits), [company, portraits]);
  const { colourOf, nameOf } = directory;

  // The side panel turns to a team's page only when the visitor has chosen that team.
  const selected = stop || following ? undefined : company.teams.find((t) => t.id === team);
  const touring = stop ? company.teams.find((t) => t.id === stop.team) : undefined;
  // What can be read so far, in the order to read it: the coordinator's summary first, then
  // each team's piece in the order it was saved.
  const finished = useMemo(() => {
    const saved = state.work.map((piece) => texts.find((text) => text.file === piece.file)).filter((text): text is RecordedWork => text !== undefined);
    const summaries = saved.filter((text) => company.teams.find((t) => t.id === text.team)?.kind === 'front-desk');
    return [...summaries, ...saved.filter((text) => !summaries.includes(text))];
  }, [state.work, texts, company]);
  const open = (file: string) => setReading(file);
  const onPage = finished.find((text) => text.file === reading);
  // Pictures are served from the recording's own folder, or by the local app for a run it
  // keeps. A run still going has its pictures put with it when it ends, so none shows before.
  const imageFor = (file: string) => {
    if (isLive) return !live.running && state.images.some((image) => image.file.endsWith(`/${file}`)) ? pictureAddress(summary.id, file) : undefined;
    const asset = recording.assets.find((a) => a.name === file);
    return asset && (summary.local ? pictureAddress(summary.id, asset.name) : `${RUNS}${asset.file}`);
  };

  const capUsd = company.budget.perJobUsd;
  const simulated = !isLive && summary.source.kind === 'scripted' ? ', simulated' : '';
  const request = isLive ? state.request : summary.request;
  // Every run says where its words came from.
  // How long the job took when it was made, which a replay's own pace does not show.
  const made = recording.job ? (Date.parse(recording.job.finishedAt) - Date.parse(recording.job.startedAt)) / 1000 : 0;
  const took = summary.source.kind === 'model' && made > 0 ? minutesAndSeconds(made) : '';
  const source = isLive
    ? `${live.running ? 'Running now' : 'Made just now'} on this computer, written by ${modelName(company.model)}`
    : summary.source.kind === 'scripted'
      ? 'Scripted demo: these replies were written by hand, not by a model'
      : `${summary.local ? 'Your run' : 'A real run'}, made on ${dayInWords(summary.source.recordedOn)}${took ? ` in ${took}` : ''} by ${modelName(summary.source.model)}`;

  // The card's tab says at a glance what kind of run is on screen.
  const tab = isLive ? (live.running ? 'Running now' : 'Your run') : summary.source.kind === 'scripted' ? 'Scripted demo' : summary.local ? 'Your run, replayed' : 'Real run, replayed';

  const playRecording = () => {
    // A run just made is played again from the copy the local app kept.
    if (isLive) return watch(summary.id);
    setFollow(true);
    setTeam(null);
    replay.play();
  };
  // Skipping takes away the button that was pressed, so the keyboard is handed the first of
  // the buttons that replace it; otherwise the next Tab would start from the top of the page.
  const actions = useRef<HTMLDivElement>(null);
  const [skipped, setSkipped] = useState(false);
  const skipToEnd = () => {
    replay.skip();
    setSkipped(true);
  };
  useEffect(() => {
    if (!skipped || replay.playing) return;
    setSkipped(false);
    actions.current?.querySelector('button')?.focus();
  }, [skipped, replay.playing]);
  // Plays the request a visitor picked. One from another company has to be loaded first,
  // which starts the page again, and it plays when it arrives.
  const [choosing, setChoosing] = useState(false);
  const playRequest = (id: string) => {
    setTour(null);
    setChoosing(false);
    if (id === summary.id) playRecording();
    else watch(id);
  };
  useEffect(() => {
    if (!playAtOnce) return;
    playRecording();
    onPlaying();
    // Only when the page for this recording first appears.
  }, []);
  // With one recording there is nothing to choose between.
  const watchOne = () => {
    // A run that ended while the page showed something else is listed from here on.
    local?.refresh();
    if (runs.length > 1) setChoosing(true);
    else playRecording();
  };

  // A line from the finished work of the run on screen, to show before it is played.
  const teaser = runs.find((run) => run.id === summary.id)?.quote;

  // The way out of a run. A replay goes back to the list it was picked from. A run just made
  // goes back to the start, once it is over: leaving one that is still going would lose sight of it.
  const back = !isLive
    ? {
        label: runs.length > 1 ? 'Back to all runs' : 'Back to the start',
        go: () => {
          replay.reset();
          setTeam(null);
          setFollow(true);
          setChoosing(runs.length > 1);
        },
      }
    : live.running
      ? undefined
      : { label: 'Back to the start', go: onLeave };

  // Until something has been played, the card introduces the project to a first-time visitor.
  const welcome = !isLive && replay.state.status === 'waiting';
  // Only the local app can start a request. The public site points to how to get it.
  const start = onStart && (
    <button type="button" onClick={() => onStart()} disabled={live.running}>
      Start a request
    </button>
  );
  const problems = [state.result?.reason ?? '', isLive ? (live.problem ?? '') : ''].filter(Boolean);
  // A run that failed on its key can be put right from here. Only the local app holds a key.
  const fixKey = state.result?.trouble === 'key' && onStart && (
    <button type="button" className="primary" onClick={() => onStart('key')}>
      Change the key
    </button>
  );

  return (
    <div className="app">
      <header className="bar">
        <strong className="brand">
          {/* The wall of cubbies in small: a square for each of the first six teams that do the work. */}
          <span className="mark" aria-hidden="true">
            {company.teams
              .filter((t) => t.kind !== 'front-desk')
              .slice(0, 6)
              .map((t) => (
                <i key={t.id} style={{ background: colourOf(t.id) }} />
              ))}
          </span>
          cubby
        </strong>
        <span className="company">{company.name}</span>
        <nav className="links" aria-label="About">
          <button type="button" onClick={startTour} disabled={tour !== null || replay.playing || live.running}>
            Tour
          </button>
          <button type="button" onClick={() => setExplaining(true)}>
            How it works
          </button>
          <a href={REPOSITORY}>
            {/* The first two words give way on a phone, where the header has one line to itself. */}
            <span className="wide">Code on </span>GitHub
          </a>
        </nav>
      </header>

      <main className="stage">
        {stop && tour !== null ? (
          <TourCard
            stop={stop}
            colour={stop.team ? colourOf(stop.team) : undefined}
            number={tour + 1}
            total={stops.length}
            onBack={() => setTour(tour - 1)}
            onNext={() => setTour(tour + 1)}
            onSkip={endTour}
          >
            <Requests runs={runs} company={summary.company} onPick={playRequest} />
          </TourCard>
        ) : welcome && choosing ? (
          <section className="intro tour" data-tab="Recorded runs" aria-label="Pick a request">
            <h1>Pick a request to watch</h1>
            <Requests runs={runs} company={summary.company} onPick={playRequest} />
            <button type="button" className="quiet-link" onClick={() => setChoosing(false)}>
              Back
            </button>
          </section>
        ) : welcome ? (
          <section className="intro" data-tab="Start here" aria-label="Welcome">
            <h1>Welcome to cubby</h1>
            <p className="lede">An agency run by AI agents. Every figure in this office is one.</p>
            {/*
              What a visitor can do first, each with a line saying what it is. The one most
              worth pressing leads: giving the teams a job where that is possible, and the
              tour where it is not.
            */}
            <ul className="choices">
              {onStart && (
                <li>
                  <button type="button" className="primary" onClick={() => onStart()}>
                    <b>Start a request</b>
                    <small>Give the teams a job, on your own key.</small>
                  </button>
                </li>
              )}
              <li>
                <button type="button" className={onStart ? undefined : 'primary'} onClick={startTour}>
                  <b>Take the tour</b>
                  <small>A walk through the office, room by room.</small>
                </button>
              </li>
              <li>
                <button type="button" onClick={watchOne}>
                  <b>Watch a recorded run</b>
                  <small>A real job a model did earlier, replayed.</small>
                </button>
              </li>
            </ul>
            {!onStart && (
              <a className="quiet-link" href={`${REPOSITORY}#run-it-on-your-computer`}>
                Or run it yourself, on your own computer
              </a>
            )}
          </section>
        ) : (
          <RunCard
            company={company}
            state={state}
            tab={tab}
            {...(summary.source.kind === 'model' ? { model: modelName(summary.source.model) } : {})}
            {...(back ? { back } : {})}
            paused={!isLive && replay.paused}
            problems={problems}
            colourOf={colourOf}
            onLook={choose}
          >
            <p className="cost">
              <b>${state.costUsd.toFixed(4)}</b> of ${capUsd.toFixed(2)} for this job{simulated}
            </p>
            <CostSplit state={state} capUsd={capUsd} />
            {isLive && <RunClock state={state} company={company} />}
            {state.result?.detail && (
              <details className="detail">
                <summary>What the provider said</summary>
                <p>{state.result.detail}</p>
              </details>
            )}
            {/* When a job is over there are three things to do next, and on a phone the first of them gets a line to itself. */}
            <div ref={actions} className={state.status === 'finished' ? 'actions after' : 'actions'}>
              {!isLive && replay.playing ? (
                <>
                  <button type="button" className="primary" onClick={replay.paused ? replay.resume : replay.pause}>
                    {replay.paused ? 'Resume' : 'Pause'}
                  </button>
                  <button type="button" onClick={playRecording}>
                    Restart
                  </button>
                  {/* For a visitor who wants what was made more than the making of it. */}
                  {state.status === 'running' && (
                    <button type="button" onClick={skipToEnd}>
                      Skip to end
                    </button>
                  )}
                </>
              ) : (
                <>
                  {/* Once a job is over, what it made is the first thing on offer. */}
                  {state.status === 'finished' && finished[0] && (
                    <button type="button" className="primary" onClick={() => open(finished[0]?.file ?? '')}>
                      {state.result?.status === 'done' ? 'Read the finished work' : 'Read what was finished'}
                    </button>
                  )}
                  {/* A run still being made has nothing to play again yet. */}
                  {!live.running && (
                    <button type="button" className={(state.status === 'finished' && finished[0]) || fixKey ? undefined : 'primary'} onClick={playRecording}>
                      Play again
                    </button>
                  )}
                  {/* The list of runs is one press away once a replay is over, as well as from the top of the card. */}
                  {!isLive && state.status === 'finished' && runs.length > 1 && (
                    <button type="button" onClick={back?.go}>
                      Watch another
                    </button>
                  )}
                </>
              )}
              {state.status === 'finished' && (fixKey || start)}
            </div>
            {/* How the run is watched, on one quieter line under what can be done to it. */}
            {state.status === 'running' && (
              <div className="tools">
                {/* A recording can be hurried along. A run being made now goes at the model's own speed. */}
                {!isLive && replay.playing && (
                  <div className="speed" role="group" aria-label="Replay speed">
                    {SPEEDS.map((speed) => (
                      <button key={speed} type="button" aria-pressed={replay.speed === speed} aria-label={speed === 1 ? 'Normal speed' : `${speed} times faster`} onClick={() => replay.setSpeed(speed)}>
                        {speed}×
                      </button>
                    ))}
                  </div>
                )}
                <button type="button" className="follow" aria-pressed={follow} onClick={() => setFollow(!follow)}>
                  Follow the action
                </button>
              </div>
            )}
          </RunCard>
        )}

        {/* After the introduction in the page, so a keyboard or a screen reader reaches "play" before the view controls. */}
        <Office company={company} state={state} selectedTeam={shown} escort={stop?.team ?? null} onSelectTeam={choose} pace={isLive ? 1 : replay.speed} />

        {/*
          During the tour the card on the left does the talking. The panel only says who is in
          the room on show, in a few quiet lines, and the room buttons are put away, since the
          tour is choosing the room. The panel can scroll, so it takes keyboard focus even when
          it holds nothing to press.
        */}
        {stop ? (
          touring && (
            <aside className="panel brief" aria-label={`Who is in ${touring.name}`}>
              <TeamPage team={touring} state={state} directory={directory} onOpen={open} brief />
            </aside>
          )
        ) : selected ? (
          <aside className="panel" data-tab="Team" tabIndex={0} aria-label={`${selected.name} team`}>
            <TeamPage team={selected} state={state} directory={directory} onOpen={open} />
          </aside>
        ) : !welcome ? (
          <aside className="panel" data-tab="The job" tabIndex={0} aria-label="This run">
            <RunPanel state={state} directory={directory} request={request} source={source} simulated={simulated !== ''} onOpen={open} />
          </aside>
        ) : (
          // Before anything is played there is no run to report on. The welcome card says one
          // thing about the run it would play, a line of its finished work, and the list of
          // requests has the side of the page to itself.
          teaser &&
          summary.source.kind === 'model' &&
          !choosing && (
            <aside className="panel pull" aria-label="A line from a recorded run">
              <figure className="teaser">
                <blockquote>“{teaser}”</blockquote>
                <figcaption>
                  From a real run by {modelName(summary.source.model)}
                </figcaption>
              </figure>
            </aside>
          )
        )}

        {/* One button for each room. On a wide screen only the room on show is named, which keeps the bar short, and the rest are named on hover. A phone has no hover, so there every room is named and the row scrolls sideways. */}
        {!stop && (
          <nav ref={roomsBar} className="rooms" aria-label="Rooms" onScroll={(event) => markEdges(event.currentTarget)}>
            <button type="button" className="whole" aria-pressed={shown === null} onClick={() => choose(null)}>
              Whole office
            </button>
            {company.teams.map((t) => {
              const next = state.upNext.includes(t.id);
              return (
                <button key={t.id} type="button" aria-label={next ? `${t.name}, up next` : t.name} data-name={t.name} aria-pressed={shown === t.id} onClick={() => choose(t.id)}>
                  <i className={state.busyTeam === t.id ? 'busy' : next ? 'next' : undefined} style={{ background: colourOf(t.id), color: colourOf(t.id) }} />
                  <span>{t.name}</span>
                </button>
              );
            })}
          </nav>
        )}
      </main>

      {onPage && <Reader work={onPage} all={finished} nameOf={nameOf} colourOf={colourOf} imageFor={imageFor} onPick={setReading} onClose={() => setReading(null)} />}
      {explaining && <HowItWorks company={company} onClose={() => setExplaining(false)} />}
    </div>
  );
}
