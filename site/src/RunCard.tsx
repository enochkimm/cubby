import type { ReactNode } from 'react';
import type { Company } from '../../src/company/types.ts';
import { listOf } from '../../src/words.ts';
import { flowOf, nowLine, teamSteps } from './replay/narrate.ts';
import type { FlowStep, Progress } from './replay/narrate.ts';
import type { OfficeState } from './replay/state.ts';

interface Props {
  company: Company;
  state: OfficeState;
  /** The words on the card's tab: what kind of run this is, such as a real one being replayed. */
  tab: string;
  /** The model that wrote the run, by name. Left out for a scripted demo, which no model wrote. */
  model?: string;
  /** The way out of this run, and where it leads. Left out while a run is being made. */
  back?: { label: string; go: () => void };
  /** True when a replay is being held part-way. */
  paused: boolean;
  /** Anything that went wrong, in words a visitor can act on. */
  problems: string[];
  colourOf: (team: string) => string;
  /** Looks at the room a step happens in. */
  onLook: (team: string) => void;
  /** The cost line and the buttons, which differ between a replay and a live run. */
  children: ReactNode;
}

const STATE_WORD: Record<Progress, string> = { done: 'done', blocked: 'blocked', now: 'now', next: 'up next', later: '' };

/**
 * The card for a run in progress. It tells the run as a story a visitor can follow without
 * knowing anything about the project: one sentence for what is happening this second, and
 * under it every step of the job from the request to the summary, with the one it is on
 * opened up to show the steps inside the team.
 */
export function RunCard({ company, state, tab, model, back, paused, problems, colourOf, onLook, children }: Props) {
  const flow = flowOf(state, company);
  const teams = flow.filter((step) => step.id === step.team);
  const position = teams.findIndex((step) => step.progress === 'now') + 1;
  // A run that has been started and has not sent word yet has nobody to name.
  const now = nowLine(state, company) || 'The job is starting.';
  const graded = company.teams.some((team) => team.kind === 'front-desk');
  // An office of six teams with two at work needs a word on where the others are.
  const desk = company.teams.find((team) => team.kind === 'front-desk')?.members[0]?.name;
  const leftOut = company.teams.filter((team) => team.kind !== 'front-desk' && !state.steps.some((step) => step.team === team.id)).map((team) => team.name);

  return (
    <section className="intro run" data-tab={tab} aria-label="This run">
      {/* The top line of the card: the way out on the left, the model that wrote the run on the right. */}
      {(back || model) && (
        <div className="top">
          {back && (
            <button type="button" className="quiet-link back" onClick={back.go}>
              {back.label}
            </button>
          )}
          {model && (
            <span className="model">
              <span className="sr-only">Written by </span>
              {model}
            </span>
          )}
        </div>
      )}
      <p className="count">
        {state.status === 'finished'
          ? 'Finished'
          : paused
            ? 'Paused'
            : state.moment === 'handoff'
              ? 'Hand-off'
              : position > 0
                ? `Team ${position} of ${teams.length}`
                : teams.every((step) => step.progress === 'done')
                  ? 'Wrapping up'
                  : teams.some((step) => step.progress === 'done')
                    ? 'Work saved'
                    : 'Starting'}
      </p>
      <h1>{now}</h1>
      {/* Read out when it changes, for visitors who cannot see the office. */}
      <p className="sr-only" role="status">
        {paused ? `Paused. ${now}` : now}
      </p>
      {problems.map((problem) => (
        <p key={problem} className="problem">
          {problem}
        </p>
      ))}

      <ol className="flow" aria-label="The steps of this job">
        {flow.map((step) => {
          const team = step.progress === 'now' ? company.teams.find((t) => t.id === step.id) : undefined;
          const inside = team ? teamSteps(state, team, graded) : undefined;
          return (
            <li key={step.id} className={step.progress} aria-current={step.progress === 'now' ? 'step' : undefined}>
              <Marker step={step} colour={step.id === step.team ? colourOf(step.id) : 'var(--ink)'} />
              <button type="button" onClick={() => step.team && onLook(step.team)}>
                {step.label}
              </button>
              {STATE_WORD[step.progress] && <small>{STATE_WORD[step.progress]}</small>}
              {inside && inside.steps.length > 1 && (
                <ol className="inside" aria-label={`Steps inside ${step.label}`}>
                  {inside.steps.map((name) => (
                    <li key={name} aria-current={name === inside.current ? 'step' : undefined}>
                      {name}
                    </li>
                  ))}
                </ol>
              )}
            </li>
          );
        })}
      </ol>
      {/* While the coordinator is still choosing, every team is listed and nothing has been left out yet. */}
      {state.route === 'chosen' && state.steps.length === 0 && (
        <p className="left-out">{desk ?? 'The coordinator'} read the request and judged that no team was needed. The answer is in the summary.</p>
      )}
      {leftOut.length > 0 && state.steps.length > 0 && state.route !== null && (
        <p className="left-out">
          {state.route === 'chosen'
            ? `${desk ?? 'The coordinator'} read the request and chose the ${listOf(teams.map((step) => step.label))} ${teams.length === 1 ? 'team' : 'teams'} for it.`
            : `${desk ? `${desk} sent this` : 'This went'} only to the ${listOf(teams.map((step) => step.label))} ${teams.length === 1 ? 'team' : 'teams'}, which the request named.`}{' '}
          Not needed: {listOf(leftOut)}.
        </p>
      )}

      {children}
    </section>
  );
}

/** The dot at the start of a step: filled when done, ringed while it is happening, empty before. */
function Marker({ step, colour }: { step: FlowStep; colour: string }) {
  const filled = step.progress === 'done' || step.progress === 'now';
  return <i aria-hidden="true" style={{ borderColor: colour, background: filled ? colour : 'transparent' }} />;
}
