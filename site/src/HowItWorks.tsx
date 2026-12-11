import { useEffect, useRef } from 'react';
import type { Company } from '../../src/company/types.ts';
import { coordinatorOf } from '../../src/company/roles.ts';

export const REPOSITORY = 'https://github.com/enochkimm/cubby';

interface Props {
  company: Company;
  onClose: () => void;
}

/**
 * A short explanation for someone who has never seen the project: what happens to a request,
 * and what keeps the teams honest and cheap. It describes the company on screen, so the
 * names and the caps are the real ones.
 */
export function HowItWorks({ company, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  const coordinator = coordinatorOf(company);
  const desk = coordinator ? `${coordinator.member.name} at the ${coordinator.team.name.toLowerCase()}` : 'The engine';
  const { perJobUsd, perMonthUsd } = company.budget;

  return (
    <dialog ref={dialog} className="reader how" aria-labelledby="how-title" onClose={onClose} onClick={(event) => event.target === dialog.current && dialog.current.close()}>
      <article>
        <header>
          <p className="by">How it works</p>
          <h1 id="how-title">A request goes in. Checked work comes out.</h1>
          <form method="dialog">
            <button type="submit">Close</button>
          </form>
        </header>

        <p>
          cubby is a small company of AI teams. A company is one file: its teams, who is on them, its house rules and what it may spend. This office is drawn from that
          file: a room for each team, a front desk, and one figure for each member.
        </p>

        <ol className="steps">
          <li>
            <h2>A request arrives, in plain words</h2>
            <p>Name the teams you want and they work in the order you name. Name none and the request goes round all of them. The route is worked out in code, before any model is called.</p>
          </li>
          <li>
            <h2>Each team works the same way</h2>
            <p>The lead splits the work. Teammates each do a piece. The lead writes it up, the checker reviews it, and the lead revises. The order is fixed, so a team cannot go round in circles.</p>
          </li>
          <li>
            <h2>House rules are checked by code</h2>
            <p>
              Words the company does not use, links that research must give, a clear call at the end of a plan: these are checked by a program, not left to a prompt. Work that still
              breaks a rule after one revision is saved as blocked and goes no further.
            </p>
          </li>
          <li>
            <h2>The front desk grades it</h2>
            <p>
              {desk} asks the same four questions of every piece: does it answer the request, is it specific, are its claims sourced, does it follow the rules. Weak work goes back once, with
              the fixes wanted.
            </p>
          </li>
          <li>
            <h2>Spending has a ceiling</h2>
            <p>
              Every model call is priced at the most it could cost before it is made. One that could take a job past ${perJobUsd.toFixed(2)}, or the month past ${perMonthUsd.toFixed(2)}, is not
              made, and the work finished so far is kept.
            </p>
          </li>
          <li>
            <h2>Nothing leaves without a person</h2>
            <p>Teams cannot send, post or buy anything. When their work calls for it they ask, and the request waits for a person to approve it.</p>
          </li>
        </ol>

        <h2>What you are watching</h2>
        <p>
          The office replays runs that were recorded earlier. Each run says where its words came from: written by a model, or scripted by hand for a demo. Watching costs nothing and
          calls no model. If you run a request on your own key, it runs in your browser, and the key goes only to Anthropic and is never stored.
        </p>
        <p className="onward-link">
          <a href={REPOSITORY}>Read the code on GitHub</a>
        </p>
      </article>
    </dialog>
  );
}
