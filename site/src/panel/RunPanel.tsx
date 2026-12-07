import type { OfficeState } from '../replay/state.ts';
import { Face, WorkCards } from './parts.tsx';
import type { Directory } from './parts.tsx';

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

/** The run on screen: the request, what is happening, what has been saved, what is waiting, and what it cost. */
export function RunPanel({ state, directory, request, source, simulated, onOpen }: Props) {
  const { company, colourOf, nameOf } = directory;
  const spending = Object.entries(state.spending);
  const calls = spending.reduce((sum, [, spent]) => sum + spent.calls, 0);

  return (
    <>
      <h3>The request</h3>
      <p className="request">{request ? `“${request}”` : 'Waiting for a request.'}</p>
      <p className="source">{source}.</p>

      <h3>Activity</h3>
      {state.feed.length === 0 && <p className="quiet">Nothing has happened yet.</p>}
      <ol className="feed" aria-live="polite">
        {state.feed.slice(-4).map((line, i) => (
          <li key={`${state.feed.length}-${i}`} className={line.tone} style={{ borderColor: colourOf(line.team) }}>
            <Face src={directory.faceOf(line.team, line.who)} colour={colourOf(line.team)} />
            <b>{line.who}</b> {line.text}
            {line.excerpt && <q>{line.excerpt}</q>}
          </li>
        ))}
      </ol>

      {state.work.length > 0 && (
        <>
          <h3>Work</h3>
          <WorkCards work={state.work} directory={directory} showTeam onOpen={onOpen} />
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
            <tfoot>
              <tr>
                <th scope="row">This job</th>
                <td>{calls} calls</td>
                <td>${state.costUsd.toFixed(4)}</td>
              </tr>
            </tfoot>
          </table>
          <p className="fine">
            {simulated ? 'Nothing was charged: this is what the run would cost at list price. ' : ''}
            The company allows ${company.budget.perJobUsd.toFixed(2)} a job and ${company.budget.perMonthUsd.toFixed(2)} a month. Each call is priced at its
            most before it is made, and one that could pass either cap is not made.
          </p>
        </>
      )}
    </>
  );
}
