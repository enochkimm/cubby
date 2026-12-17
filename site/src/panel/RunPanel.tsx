import { useState } from 'react';
import { plainWords } from '../replay/state.ts';
import type { OfficeState } from '../replay/state.ts';
import { Face, WorkCards } from './parts.tsx';
import type { Directory } from './parts.tsx';

/** How many of the latest activity lines are shown. */
const SHOWN = 4;

/** A request longer than this is shown by its opening lines, with the rest one press away. */
const LONG_REQUEST = 150;

interface Props {
  state: OfficeState;
  directory: Directory;
  request: string;
  /** Where the words of this run came from, in a sentence. */
  source: string;
  /** True when the costs shown are what a run would cost, not money spent. */
  simulated: boolean;
  onOpen: (file: string) => void;
}

/**
 * The run on screen: the request, what is happening, what has been saved and what is waiting.
 * What changes as the run goes is kept in view, so the request is cut to its opening lines
 * and the cost of each team, which the run's own card already totals, is folded away.
 */
export function RunPanel({ state, directory, request, source, simulated, onOpen }: Props) {
  const { company, colourOf, nameOf } = directory;
  const spending = Object.entries(state.spending);
  const calls = spending.reduce((sum, [, spent]) => sum + spent.calls, 0);
  const [whole, setWhole] = useState(false);
  const long = request.length > LONG_REQUEST;

  return (
    <>
      <h2 className="label">The request</h2>
      <p id="panel-request" className={long && !whole ? 'request cut' : 'request'}>
        {request ? `“${request}”` : 'Waiting for a request.'}
      </p>
      {long && (
        <button type="button" className="quiet-link whole" aria-expanded={whole} aria-controls="panel-request" onClick={() => setWhole(!whole)}>
          {whole ? 'Show less' : 'Show all of it'}
        </button>
      )}
      <p className="source">{source}.</p>

      <h2 className="label">Activity</h2>
      {state.feed.length === 0 && <p className="quiet">Nothing has happened yet.</p>}
      <ol className="feed" aria-live="polite">
        {state.feed.slice(-SHOWN).map((line, i) => {
          const face = directory.faceOf(line.team, line.who);
          return (
            // Keyed by its place in the whole list, so a new line is added and announced by itself
            // and the lines already on screen are left alone.
            <li key={Math.max(0, state.feed.length - SHOWN) + i} className={line.tone}>
              {/* Who did it: a member's face, or the team's colour for something no one member did. */}
              {face ? <Face src={face} colour={colourOf(line.team)} /> : <i style={{ background: colourOf(line.team) }} />}
              <div>
                <p>
                  <b>{line.who}</b> {line.text}
                </p>
                {line.excerpt && <q>{line.excerpt}</q>}
              </div>
            </li>
          );
        })}
      </ol>

      {state.work.length > 0 && (
        <>
          <h2 className="label">Work</h2>
          <WorkCards work={state.work} directory={directory} showTeam onOpen={onOpen} />
        </>
      )}

      {state.approvals.length > 0 && (
        <>
          <h2 className="label">Waiting for a person</h2>
          <ul className="approvals">
            {state.approvals.map((approval) => (
              <li key={approval.id} style={{ borderColor: colourOf(approval.team ?? '') }}>
                <b>
                  {approval.kind === 'spend' ? 'Spend' : 'Send'}
                  {approval.usd !== undefined && ` $${approval.usd}`}
                </b>{' '}
                {plainWords(approval.what)}
              </li>
            ))}
          </ul>
          <p className="fine">Teams cannot buy or send anything. They ask, and nothing happens until a person approves.</p>
        </>
      )}

      {spending.length > 0 && (
        <details className="more">
          <summary>Cost by team</summary>
          <table className="costs">
            <tbody>
              {spending.map(([id, spent]) => (
                <tr key={id}>
                  <th scope="row">
                    <i style={{ background: colourOf(id) }} />
                    {nameOf(id)}
                  </th>
                  <td>{count(spent.calls)}</td>
                  <td>${spent.usd.toFixed(4)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">This job</th>
                <td>{count(calls)}</td>
                <td>${state.costUsd.toFixed(4)}</td>
              </tr>
            </tfoot>
          </table>
          <p className="fine">
            {simulated ? 'Nothing was charged: this is what the run would cost at list price. ' : ''}
            The company allows ${company.budget.perJobUsd.toFixed(2)} a job and ${company.budget.perMonthUsd.toFixed(2)} a month. Each call is priced at its
            most before it is made, and one that could pass either cap is not made.
          </p>
        </details>
      )}
    </>
  );
}

function count(calls: number): string {
  return `${calls} ${calls === 1 ? 'call' : 'calls'}`;
}
