import { useEffect, useMemo, useState } from 'react';
import type { JobStatus } from '../../src/events.ts';
import type { Recording, RecordedWork, RunSummary } from '../../src/recording.ts';
import { HowItWorks, REPOSITORY } from './HowItWorks.tsx';
import { RunPicker } from './RunPicker.tsx';
import { OwnKeyDialog } from './live/OwnKeyDialog.tsx';
import { useLiveRun } from './live/useLiveRun.ts';
import { Office } from './office/Office.tsx';
import { drawPortraits } from './office/portraits.ts';
import { RunPanel } from './panel/RunPanel.tsx';
import { TeamPage } from './panel/TeamPage.tsx';
import { directoryFor } from './panel/parts.tsx';
import { Reader } from './reader/Reader.tsx';
import type { OfficeState } from './replay/state.ts';
import { useReplay } from './replay/useReplay.ts';
import { TourCard } from './tour/TourCard.tsx';
import { tourFor } from './tour/stops.ts';

const RUNS = `${import.meta.env.BASE_URL}runs/`;

async function load<T>(file: string): Promise<T> {
  const response = await fetch(`${RUNS}${file}`);
  if (!response.ok) throw new Error(`Could not load ${file}.`);
  return (await response.json()) as T;
}

/** The recorded runs a visitor can pick from, and the one they picked, loaded on demand. */
function useRuns(): { runs: RunSummary[]; recording: Recording | null; pick: (id: string) => void } {
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const [recording, setRecording] = useState<Recording | null>(null);

  useEffect(() => {
    void load<RunSummary[]>('index.json').then((list) => {
      setRuns(list);
      setPicked((current) => current ?? list[0]?.id ?? null);
    });
  }, []);

  useEffect(() => {
    if (!picked) return;
    let current = true;
    void load<Recording>(`${picked}.json`).then((loaded) => {
      if (current) setRecording(loaded);
    });
    return () => {
      current = false;
    };
  }, [picked]);

  return { runs, recording, pick: setPicked };
}

export function App() {
  const { runs, recording, pick } = useRuns();
  if (!recording) return <p className="loading">Opening the office…</p>;
  // A different run may be a different company, so everything on the page starts again.
  return <Site key={recording.summary.id} runs={runs} recording={recording} pick={pick} />;
}

const ENDINGS: Record<JobStatus, string> = {
  done: 'The job is done.',
  blocked: 'Blocked by a house rule.',
  stopped: 'Stopped at the cost cap.',
  failed: 'The job could not finish.',
};

/** A reason for stopping, in words a visitor can act on where the raw one would not help. */
function explain(reason: string): string {
  return /^401\b/.test(reason) ? `Anthropic did not accept that key. Check it and try again. (${reason})` : reason;
}

function headlineFor(state: OfficeState, nameOf: (id: string) => string): string {
  if (state.status === 'waiting') return 'The office is quiet.';
  if (state.busyTeam) {
    const next = state.upNext.map(nameOf).join(' and ');
    return next ? `${nameOf(state.busyTeam)} is working. ${next} is up next.` : `${nameOf(state.busyTeam)} is working.`;
  }
  // Between the request arriving and the first team starting, nobody is busy yet.
  if (state.status === 'running') return 'The request has arrived.';
  return state.result ? ENDINGS[state.result.status] : 'The job is done.';
}

const TOUR_SEEN = 'cubby.tour-seen';

/** Whether this browser has been offered the tour before. Storage can be unavailable, in which case it is offered again. */
function tourWasSeen(): boolean {
  try {
    return window.localStorage.getItem(TOUR_SEEN) !== null;
  } catch {
    return false;
  }
}

function rememberTour(): void {
  try {
    window.localStorage.setItem(TOUR_SEEN, '1');
  } catch {
    // Nothing is lost but the memory of it: the tour will be offered again next time.
  }
}

interface SiteProps {
  runs: RunSummary[];
  recording: Recording;
  pick: (id: string) => void;
}

/**
 * The whole page: the office, and the cards that float over it. It shows one of two things,
 * a recorded run being replayed or a live run on the visitor's own key, and both reach the
 * office the same way, as an OfficeState.
 */
function Site({ runs, recording, pick }: SiteProps) {
  const { company, summary } = recording;
  const replay = useReplay(recording.events);
  const live = useLiveRun(company);
  const [mode, setMode] = useState<'replay' | 'live'>('replay');
  const [team, setTeam] = useState<string | null>(null);
  const [reading, setReading] = useState<RecordedWork | null>(null);
  const [askingForKey, setAskingForKey] = useState(false);
  const [explaining, setExplaining] = useState(false);

  // The guided tour: which stop it is at, or null when it is not running. A first-time
  // visitor is offered it before anything else.
  const stops = useMemo(() => tourFor(company), [company]);
  const [tour, setTour] = useState<number | null>(null);
  const [offered, setOffered] = useState(tourWasSeen);
  const stop = tour === null ? undefined : stops[tour];
  const startTour = () => {
    rememberTour();
    setOffered(true);
    setTeam(null);
    setTour(0);
  };
  const endTour = () => {
    rememberTour();
    setOffered(true);
    setTour(null);
  };
  // Escape leaves the tour, unless a dialog is open, which Escape closes first.
  useEffect(() => {
    if (tour === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('dialog[open]')) setTour(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tour]);
  // While the tour runs it chooses the room on show. Choosing a room by hand leaves the tour.
  const shown = stop ? stop.team : team;
  const choose = (id: string | null) => {
    setTour(null);
    setTeam(id);
  };

  const isLive = mode === 'live';
  const state = isLive ? live.state : replay.state;
  const texts = isLive ? live.work : recording.work;

  // Everyone's picture, drawn once per company after the page is up.
  const [portraits, setPortraits] = useState<Record<string, string>>({});
  useEffect(() => setPortraits(drawPortraits(company)), [company]);
  const directory = useMemo(() => directoryFor(company, portraits), [company, portraits]);
  const { colourOf, nameOf } = directory;

  const selected = company.teams.find((t) => t.id === shown);
  const open = (file: string) => setReading(texts.find((work) => work.file === file) ?? null);
  // Pictures are served from the recording's own folder. A live run in the browser makes none.
  const imageFor = (file: string) => {
    const asset = isLive ? undefined : recording.assets.find((a) => a.name === file);
    return asset && `${RUNS}${asset.file}`;
  };

  const capUsd = company.budget.perJobUsd;
  const simulated = !isLive && summary.source.kind === 'scripted' ? ', simulated' : '';
  const request = isLive ? state.request : summary.request;
  // Every run says where its words came from.
  const source = isLive
    ? `Live run on your own key, written by ${company.model}`
    : summary.source.kind === 'scripted'
      ? 'Scripted demo: these replies were written by hand, not by a model'
      : `Recorded run: written by ${summary.source.model} on ${summary.source.recordedOn}`;

  const playRecording = () => {
    setMode('replay');
    replay.play();
  };
  // Until something has been played, the card introduces the project to a first-time visitor.
  const welcome = !isLive && replay.state.status === 'waiting';
  const headline = !isLive && replay.paused ? `Paused. ${headlineFor(state, nameOf)}` : headlineFor(state, nameOf);

  return (
    <div className="app">
      <header className="bar">
        <strong className="brand">cubby</strong>
        <span className="company">{company.name}</span>
        <nav className="links" aria-label="About">
          <button type="button" onClick={startTour} disabled={tour !== null || replay.playing || live.running}>
            Tour
          </button>
          <button type="button" onClick={() => setExplaining(true)}>
            How it works
          </button>
          <a href={REPOSITORY}>Code on GitHub</a>
        </nav>
      </header>

      <main className="stage">
        {stop && tour !== null ? (
          <TourCard
            stop={stop}
            number={tour + 1}
            total={stops.length}
            onBack={() => setTour(tour - 1)}
            onNext={() => setTour(tour + 1)}
            onSkip={endTour}
            onPlay={() => {
              endTour();
              playRecording();
            }}
          />
        ) : welcome && !offered ? (
          <section className="intro" aria-label="Welcome">
            <h1>A small company of AI teams</h1>
            <p className="lede">Each room is a team. Take a short tour of who does what, or go straight to watching them work.</p>
            <div className="actions">
              <button type="button" className="primary" onClick={startTour}>
                Take the tour
              </button>
              <button type="button" onClick={endTour}>
                Skip
              </button>
            </div>
          </section>
        ) : (
          <section className="intro" aria-label={welcome ? 'Welcome' : 'This run'}>
            {welcome ? (
              <>
                <h1>A small company of AI teams</h1>
                <p className="lede">
                  Each room is a team. Pick a request and watch it go from the front desk, through the teams, to finished work.
                </p>
              </>
            ) : (
              <>
                <h1>{headline}</h1>
                {state.result?.reason && <p className="problem">{explain(state.result.reason)}</p>}
                {isLive && live.problem && <p className="problem">{live.problem}</p>}
                <div className="meter" role="img" aria-label={`$${state.costUsd.toFixed(4)} of a $${capUsd.toFixed(2)} cap for this job${simulated}`}>
                  <span style={{ width: `${Math.min(100, (state.costUsd / capUsd) * 100)}%` }} />
                </div>
                <p className="cost">
                  <b>${state.costUsd.toFixed(4)}</b> of ${capUsd.toFixed(2)} for this job{simulated}
                </p>
              </>
            )}
            {/* Read out when it changes, for visitors who cannot see the office. */}
            <p className="sr-only" role="status">
              {welcome ? '' : headline}
            </p>

            <RunPicker
              runs={runs}
              current={isLive ? null : summary.id}
              disabled={live.running}
              onPick={(id) => {
                // Choosing a recording leaves a live run, even when it is the recording already loaded.
                setMode('replay');
                pick(id);
              }}
            />

            <div className="actions">
              {!isLive && replay.playing ? (
                <>
                  <button type="button" className="primary" onClick={replay.paused ? replay.resume : replay.pause}>
                    {replay.paused ? 'Resume' : 'Pause'}
                  </button>
                  <button type="button" onClick={playRecording}>
                    Restart
                  </button>
                </>
              ) : (
                <button type="button" className="primary" onClick={playRecording} disabled={live.running}>
                  {isLive || replay.state.status === 'waiting' ? 'Play this run' : 'Play again'}
                </button>
              )}
              <button type="button" onClick={() => setAskingForKey(true)} disabled={live.running}>
                {live.running ? 'Running…' : 'Use your own key'}
              </button>
            </div>
          </section>
        )}

        {/* After the introduction in the page, so a keyboard or a screen reader reaches "play" before the view controls. */}
        <Office company={company} state={state} selectedTeam={shown} escort={stop?.team ?? null} onSelectTeam={choose} />

        {/* It can scroll, so it takes keyboard focus even when it holds nothing to press. */}
        <aside className="panel" tabIndex={0} aria-label={selected ? `${selected.name} team` : 'This run'}>
          {selected ? (
            <TeamPage team={selected} state={state} directory={directory} onOpen={open} />
          ) : (
            <RunPanel state={state} directory={directory} request={request} source={source} simulated={simulated !== ''} onOpen={open} />
          )}
        </aside>

        <nav className="rooms" aria-label="Rooms">
          <button type="button" aria-pressed={shown === null} onClick={() => choose(null)}>
            Whole office
          </button>
          {company.teams.map((t) => (
            <button key={t.id} type="button" aria-pressed={shown === t.id} onClick={() => choose(t.id)}>
              <i className={state.busyTeam === t.id ? 'busy' : undefined} style={{ background: colourOf(t.id) }} />
              {t.name}
              {state.upNext.includes(t.id) && <small>up next</small>}
            </button>
          ))}
        </nav>
      </main>

      {reading && <Reader work={reading} teamName={nameOf(reading.team)} colour={colourOf(reading.team)} imageFor={imageFor} onClose={() => setReading(null)} />}
      {explaining && <HowItWorks company={company} onClose={() => setExplaining(false)} />}
      {askingForKey && (
        <OwnKeyDialog
          company={company}
          suggestion={summary.request}
          onClose={() => setAskingForKey(false)}
          onRun={(apiKey, text) => {
            setMode('live');
            void live.start(apiKey, text);
          }}
        />
      )}
    </div>
  );
}
