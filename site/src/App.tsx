import { useEffect, useState } from 'react';
import type { Recording, RecordedWork, RunSummary } from '../../src/recording.ts';
import { Office } from './office/Office.tsx';
import { Reader } from './reader/Reader.tsx';
import { useReplay } from './replay/useReplay.ts';
import { teamColour } from './theme.ts';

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

/** Says, for every run, whether a model wrote it or it was scripted. */
function sourceLine(summary: RunSummary): string {
  return summary.source.kind === 'scripted'
    ? 'Scripted demo: these replies were written by hand, not by a model'
    : `Recorded run: written by ${summary.source.model} on ${summary.source.recordedOn}`;
}

export function App() {
  const { runs, recording, pick } = useRuns();
  const { state, playing, play } = useReplay(recording?.events ?? null);
  const [team, setTeam] = useState<string | null>(null);
  const [reading, setReading] = useState<RecordedWork | null>(null);

  if (!recording) return <p className="loading">Opening the office…</p>;

  const { company, summary } = recording;
  const colourOf = (id: string) => teamColour(company.teams.findIndex((t) => t.id === id));
  const nameOf = (id: string) => company.teams.find((t) => t.id === id)?.name ?? id;
  const selected = company.teams.find((t) => t.id === team);
  const open = (file: string) => setReading(recording.work.find((work) => work.file === file) ?? null);

  const headline =
    state.status === 'waiting' ? 'The office is quiet.' : state.busyTeam ? `${nameOf(state.busyTeam)} is working.` : 'The job is done.';
  const capUsd = company.budget.perJobUsd;
  const simulated = summary.source.kind === 'scripted' ? ', simulated' : '';

  const workCards = (list: typeof state.work, showTeam: boolean) => (
    <ul className="cards">
      {list.map((work) => (
        <li key={work.file}>
          <button type="button" style={{ borderColor: colourOf(work.team) }} onClick={() => open(work.file)}>
            {showTeam && <span>{nameOf(work.team)}</span>}
            {work.title}
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="app">
      <header className="bar">
        <strong className="brand">cubby</strong>
        <span className="company">{company.name}</span>
      </header>

      <main className="stage">
        <Office company={company} state={state} selectedTeam={team} onSelectTeam={setTeam} />

        <section className="intro">
          <h1 aria-live="polite">{headline}</h1>
          <div className="meter" role="img" aria-label={`$${state.costUsd.toFixed(4)} of a $${capUsd.toFixed(2)} cap for this job${simulated}`}>
            <span style={{ width: `${Math.min(100, (state.costUsd / capUsd) * 100)}%` }} />
          </div>
          <p className="cost">
            <b>${state.costUsd.toFixed(4)}</b> of ${capUsd.toFixed(2)} for this job{simulated}
          </p>
          <button type="button" className="primary" onClick={play}>
            {state.status === 'waiting' ? 'Play this run' : playing ? 'Restart' : 'Play again'}
          </button>

          {runs.length > 1 && (
            <div className="presets">
              <h2>Pick a request</h2>
              {runs.map((run) => (
                <button key={run.id} type="button" aria-pressed={run.id === summary.id} onClick={() => pick(run.id)}>
                  {run.label}
                </button>
              ))}
            </div>
          )}
        </section>

        <aside className="panel">
          {selected ? (
            <>
              <h2 className="team-name" style={{ borderColor: colourOf(selected.id) }}>
                {selected.name}
              </h2>
              <p className="quiet">{selected.does}</p>
              <ul className="people">
                {selected.members.map((member) => (
                  <li key={member.name}>
                    <b>{member.name}</b> <span className="role">{member.role}</span>
                    <br />
                    {member.focus}
                  </li>
                ))}
              </ul>
              <h3>Work</h3>
              {workCards(
                state.work.filter((work) => work.team === selected.id),
                false,
              )}
              {state.work.every((work) => work.team !== selected.id) && <p className="quiet">Nothing yet in this run.</p>}
            </>
          ) : (
            <>
              <h3>The request</h3>
              <p className="request">“{summary.request}”</p>
              <p className="source">{sourceLine(summary)}.</p>
              <h3>Activity</h3>
              {state.feed.length === 0 && <p className="quiet">Nothing has happened yet.</p>}
              <ol className="feed" aria-live="polite">
                {state.feed.slice(-4).map((line, i) => (
                  <li key={`${state.feed.length}-${i}`} className={line.tone} style={{ borderColor: colourOf(line.team) }}>
                    <b>{line.who}</b> {line.text}
                    {line.excerpt && <q>{line.excerpt}</q>}
                  </li>
                ))}
              </ol>
              {state.work.length > 0 && (
                <>
                  <h3>Work</h3>
                  {workCards(state.work, true)}
                </>
              )}
            </>
          )}
        </aside>

        <nav className="rooms" aria-label="Rooms">
          <button type="button" aria-pressed={team === null} onClick={() => setTeam(null)}>
            Whole office
          </button>
          {company.teams.map((t) => (
            <button key={t.id} type="button" aria-pressed={team === t.id} onClick={() => setTeam(t.id)}>
              <i style={{ background: colourOf(t.id) }} />
              {t.name}
            </button>
          ))}
        </nav>
      </main>

      {reading && <Reader work={reading} teamName={nameOf(reading.team)} colour={colourOf(reading.team)} onClose={() => setReading(null)} />}
    </div>
  );
}
