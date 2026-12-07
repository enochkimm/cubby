import { useEffect, useState } from 'react';
import type { JobStatus } from '../../src/events.ts';
import type { Recording, RecordedWork, RunSummary } from '../../src/recording.ts';
import { OwnKeyDialog } from './live/OwnKeyDialog.tsx';
import { useLiveRun } from './live/useLiveRun.ts';
import { Office } from './office/Office.tsx';
import { Reader } from './reader/Reader.tsx';
import type { OfficeState } from './replay/state.ts';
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

export function App() {
  const { runs, recording, pick } = useRuns();
  if (!recording) return <p className="loading">Opening the office…</p>;
  return <Site runs={runs} recording={recording} pick={pick} />;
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
  if (state.busyTeam) return `${nameOf(state.busyTeam)} is working.`;
  return state.result ? ENDINGS[state.result.status] : 'The job is done.';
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

  const isLive = mode === 'live';
  const state = isLive ? live.state : replay.state;
  const texts = isLive ? live.work : recording.work;

  const colourOf = (id: string) => teamColour(company.teams.findIndex((t) => t.id === id));
  const nameOf = (id: string) => company.teams.find((t) => t.id === id)?.name ?? id;
  const selected = company.teams.find((t) => t.id === team);
  const open = (file: string) => setReading(texts.find((work) => work.file === file) ?? null);

  const capUsd = company.budget.perJobUsd;
  const simulated = !isLive && summary.source.kind === 'scripted' ? ', simulated' : '';
  const request = isLive ? state.request : summary.request;
  // Every run says where its words came from.
  const source = isLive
    ? `Live run on your own key, written by ${company.model}`
    : summary.source.kind === 'scripted'
      ? 'Scripted demo: these replies were written by hand, not by a model'
      : `Recorded run: written by ${summary.source.model} on ${summary.source.recordedOn}`;

  const playRecording = (id?: string) => {
    setMode('replay');
    if (id && id !== summary.id) pick(id);
    else replay.play();
  };

  const workCards = (list: OfficeState['work'], showTeam: boolean) => (
    <ul className="cards">
      {list.map((work) => (
        <li key={work.file}>
          <button type="button" style={{ borderColor: colourOf(work.team) }} onClick={() => open(work.file)}>
            {showTeam && <span>{nameOf(work.team)}</span>}
            {work.title}
            {work.status === 'blocked' && <span>Blocked by a house rule</span>}
          </button>
        </li>
      ))}
    </ul>
  );

  const spending = Object.entries(state.spending);

  return (
    <div className="app">
      <header className="bar">
        <strong className="brand">cubby</strong>
        <span className="company">{company.name}</span>
      </header>

      <main className="stage">
        <Office company={company} state={state} selectedTeam={team} onSelectTeam={setTeam} />

        <section className="intro">
          <h1 aria-live="polite">{headlineFor(state, nameOf)}</h1>
          {state.result?.reason && <p className="problem">{explain(state.result.reason)}</p>}
          {isLive && live.problem && <p className="problem">{live.problem}</p>}
          <div className="meter" role="img" aria-label={`$${state.costUsd.toFixed(4)} of a $${capUsd.toFixed(2)} cap for this job${simulated}`}>
            <span style={{ width: `${Math.min(100, (state.costUsd / capUsd) * 100)}%` }} />
          </div>
          <p className="cost">
            <b>${state.costUsd.toFixed(4)}</b> of ${capUsd.toFixed(2)} for this job{simulated}
          </p>
          <div className="actions">
            <button type="button" className="primary" onClick={() => playRecording()} disabled={live.running}>
              {isLive || replay.state.status === 'waiting' ? 'Play the recording' : replay.playing ? 'Restart' : 'Play again'}
            </button>
            <button type="button" onClick={() => setAskingForKey(true)} disabled={live.running}>
              {live.running ? 'Running…' : 'Use your own key'}
            </button>
          </div>

          {runs.length > 1 && (
            <div className="presets">
              <h2>Pick a request</h2>
              {runs.map((run) => (
                <button key={run.id} type="button" aria-pressed={!isLive && run.id === summary.id} onClick={() => playRecording(run.id)} disabled={live.running}>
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
              <p className="request">{request ? `“${request}”` : 'Waiting for a request.'}</p>
              <p className="source">{source}.</p>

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

              {state.approvals.length > 0 && (
                <>
                  <h3>Waiting for a person</h3>
                  <ul className="approvals">
                    {state.approvals.map((approval) => (
                      <li key={approval.id} style={{ borderColor: colourOf(approval.team ?? '') }}>
                        <b>
                          {approval.kind === 'spend' ? 'Spend' : 'Send'}
                          {approval.usd !== undefined && ` $${approval.usd}`}
                        </b>{' '}
                        {approval.what}
                      </li>
                    ))}
                  </ul>
                  <p className="fine">Teams cannot buy or send anything. They ask, and nothing happens until a person approves.</p>
                </>
              )}

              {spending.length > 0 && (
                <>
                  <h3>Costs</h3>
                  <table className="costs">
                    <tbody>
                      {spending.map(([id, spent]) => (
                        <tr key={id}>
                          <th scope="row">
                            <i style={{ background: colourOf(id) }} />
                            {nameOf(id)}
                          </th>
                          <td>{spent.calls} calls</td>
                          <td>${spent.usd.toFixed(4)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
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
