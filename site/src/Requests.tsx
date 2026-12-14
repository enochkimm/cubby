import { useState } from "react";
import type { RunSummary } from "../../src/recording.ts";
import { modelName } from "../../src/cost/estimate.ts";
import { shortAbout } from "../../src/words.ts";
import { groupsOf } from "./groups.ts";
import type { Choice } from "./groups.ts";

interface Props {
  runs: RunSummary[];
  /** The company whose office is on screen, which is the one whose runs are shown first. */
  company?: string;
  /** Starts the run for the request that was picked. */
  onPick: (id: string) => void;
}

/**
 * What is worth knowing about a run before choosing it, and no more: how big a job it was
 * and how long it took. A run a model wrote carries the model's name beside this, so only the
 * visitor's own runs and the demos written by hand are marked here.
 */
function notesOn(run: RunSummary): string {
  if (run.source.kind === "scripted") return "Scripted demo";
  const ending = {
    done: "",
    blocked: "stopped by a house rule",
    stopped: "stopped at its spending limit",
    failed: "did not finish",
  }[run.status ?? "done"];
  const teams = run.teams
    ? `${run.teams} ${run.teams === 1 ? "team" : "teams"}`
    : "";
  return [
    run.local ? "Your run" : "",
    teams,
    run.seconds ? shortAbout(run.seconds) : "",
    ending,
  ]
    .filter(Boolean)
    .join(", ");
}

/**
 * A model's name without its maker or its version, which are read out and not shown. In a
 * list every name starts with the same word, and the room is better spent on the part that differs.
 */
function Short({ name }: { name: string }) {
  const parts = /^(Claude )(\w+)( [\d.]+)?$/u.exec(name);
  if (!parts) return <>{name}</>;
  return (
    <>
      <span className="sr-only">{parts[1]}</span>
      {parts[2]}
      {parts[3] && <span className="sr-only">{parts[3]}</span>}
    </>
  );
}

/** One request that was run on several models: the request once, and a button for each model. */
function ModelChoice({
  choice,
  first,
  onPick,
}: {
  choice: Extract<Choice, { kind: "models" }>;
  first: boolean;
  onPick: (id: string) => void;
}) {
  const title = `models-${choice.series}`;
  return (
    <div className="by-model" role="group" aria-labelledby={title}>
      <b id={title}>{choice.label}</b>
      <small>Run once on each model. Pick one:</small>
      <div>
        {choice.runs.map((run, at) => (
          <button
            key={run.id}
            type="button"
            autoFocus={first && at === 0}
            onClick={() => onPick(run.id)}
          >
            <Short
              name={
                run.source.kind === "model"
                  ? modelName(run.source.model)
                  : run.label
              }
            />
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * The requests a visitor can watch the office take, each as a row that plays it. Shown when
 * the tour ends and when "Watch a recorded run" is pressed, which is when a visitor knows
 * enough to choose one.
 *
 * Every run was asked of a company, and each company has an office of its own. So the
 * company is chosen first, with a switch that says that is what it is, and only that
 * company's runs are listed. A row says as little as lets a visitor choose: the request,
 * the model that wrote it, and the size of the job. A request that was run on several
 * models is listed once, with a button for each model.
 */
export function Requests({ runs, company, onPick }: Props) {
  const groups = groupsOf(runs);
  const [picked, setPicked] = useState(company);
  // Until the switch is used, the list has just opened, and focus goes to its first row.
  // After that the visitor is at the switch, and taking focus from it would be a surprise.
  const [opening, setOpening] = useState(true);
  const shown = groups.find((group) => group.key === picked) ?? groups[0];
  if (!shown) return null;
  return (
    <div className="requests">
      <div className="company">
        <span id="requests-company">Company</span>
        {groups.length > 1 ? (
          <div
            className="switch"
            role="group"
            aria-labelledby="requests-company"
          >
            {groups.map((group) => (
              <button
                key={group.key}
                type="button"
                aria-pressed={group.key === shown.key}
                onClick={() => {
                  setOpening(false);
                  setPicked(group.key);
                }}
              >
                {group.title}
              </button>
            ))}
          </div>
        ) : (
          <b>{shown.title}</b>
        )}
        {shown.about && <p>{shown.about}</p>}
      </div>
      <ul aria-label={`Requests to ${shown.title}`}>
        {shown.choices.map((choice, nth) => {
          // The list takes the place of the button that opened it, so focus moves to its first choice.
          const first = opening && nth === 0;
          if (choice.kind === "models") {
            return (
              <li key={choice.series}>
                <ModelChoice choice={choice} first={first} onPick={onPick} />
              </li>
            );
          }
          const { run } = choice;
          return (
            <li key={run.id}>
              <button
                type="button"
                autoFocus={first}
                onClick={() => onPick(run.id)}
              >
                <b>{run.label}</b>
                <span className="facts">
                  {/* Which model wrote it. */}
                  {run.source.kind === "model" && (
                    <span className="model">
                      <span className="sr-only">Written by </span>
                      <Short name={modelName(run.source.model)} />
                    </span>
                  )}
                  <small>{notesOn(run)}</small>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
