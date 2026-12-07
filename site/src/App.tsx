import { useEffect, useState } from 'react';
import type { Recording } from '../../src/recording.ts';
import { Office } from './office/Office.tsx';
import { useReplay } from './replay/useReplay.ts';
import { teamColour } from './theme.ts';

/** Loads the recorded demo for one example company. */
function useRecording(name: string): Recording | null {
  const [recording, setRecording] = useState<Recording | null>(null);
  useEffect(() => {
    let current = true;
    void fetch(`${import.meta.env.BASE_URL}demo/${name}.json`)
      .then((response) => response.json() as Promise<Recording>)
      .then((loaded) => {
        if (current) setRecording(loaded);
      });
    return () => {
      current = false;
    };
  }, [name]);
  return recording;
}

export function App() {
  const recording = useRecording('game-studio');
  const { state, playing, play } = useReplay(recording?.events ?? null);
  const [team, setTeam] = useState<string | null>(null);

  if (!recording) return <p className="loading">Opening the office…</p>;

  const { company } = recording;
  const colourOf = (id: string) => teamColour(company.teams.findIndex((t) => t.id === id));
  const nameOf = (id: string) => company.teams.find((t) => t.id === id)?.name ?? id;
  const selected = company.teams.find((t) => t.id === team);

  return (
    <div className="app">
      <header className="bar">
        <strong className="brand">cubby</strong>
        <span className="company">{company.name}</span>
        <span className="demo-tag">Demo run: scripted replies, nothing is spent</span>
        <button type="button" onClick={play}>
          {state.status === 'waiting' ? 'Play the demo' : playing ? 'Restart' : 'Play again'}
        </button>
      </header>

      <main className="stage">
        <Office company={company} state={state} selectedTeam={team} onSelectTeam={setTeam} />

        {selected && (
          <aside className="panel">
            <button type="button" className="back" onClick={() => setTeam(null)}>
              Whole office
            </button>
            <h2 style={{ borderColor: colourOf(selected.id) }} className="team-name">
              {selected.name}
            </h2>
            <p className="request">{selected.does}</p>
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
            <ul className="cards">
              {state.work.filter((work) => work.team === selected.id).map((work) => (
                <li key={work.file} style={{ borderColor: colourOf(work.team) }}>
                  {work.title}
                </li>
              ))}
            </ul>
            {state.work.every((work) => work.team !== selected.id) && <p className="request">Nothing yet in this run.</p>}
          </aside>
        )}

        <aside className="panel" aria-live="polite" hidden={selected !== undefined}>
          <h2>{state.status === 'waiting' ? 'The office is quiet' : state.busyTeam ? `${nameOf(state.busyTeam)} is working` : 'Finished'}</h2>
          {state.request && <p className="request">“{state.request}”</p>}

          <ol className="feed">
            {state.feed.slice(-9).map((line, i) => (
              <li key={`${state.feed.length}-${i}`} className={line.tone} style={{ borderColor: colourOf(line.team) }}>
                <b>{line.who}</b> {line.text}
              </li>
            ))}
          </ol>

          {state.work.length > 0 && (
            <>
              <h3>Work</h3>
              <ul className="cards">
                {state.work.map((work) => (
                  <li key={work.file} style={{ borderColor: colourOf(work.team) }}>
                    <span>{nameOf(work.team)}</span>
                    {work.title}
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="cost">Simulated cost so far: ${state.costUsd.toFixed(4)}</p>
        </aside>
      </main>
    </div>
  );
}
