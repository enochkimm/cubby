import { useEffect, useRef, useState } from 'react';
import type { Company } from '../../../src/company/types.ts';
import { readRequest } from '../../../src/request/read.ts';
import type { Step } from '../../../src/request/read.ts';

interface Props {
  company: Company;
  /** A request to start from, which the visitor can change. */
  suggestion: string;
  onRun: (apiKey: string, request: string) => void;
  onClose: () => void;
}

/**
 * Asks for the visitor's own API key and a request, shows how the request will be read and
 * the most it can cost, and starts a real run when they say so.
 *
 * The key lives in the password field and nowhere else. It is read once, when the form is
 * sent, and handed straight to the caller.
 */
export function OwnKeyDialog({ company, suggestion, onRun, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const key = useRef<HTMLInputElement>(null);
  const [request, setRequest] = useState(suggestion);
  const [hasKey, setHasKey] = useState(false);

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  const reading = readRequest(request, company);
  const nameOf = (id: string) => company.teams.find((t) => t.id === id)?.name ?? id;
  const cap = `$${company.budget.perJobUsd.toFixed(2)}`;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const apiKey = key.current?.value.trim() ?? '';
    if (!apiKey || !reading.ok) return;
    onRun(apiKey, request.trim());
    dialog.current?.close();
  };

  return (
    <dialog ref={dialog} className="reader own-key" aria-labelledby="own-key-title" onClose={onClose} onClick={(event) => event.target === dialog.current && dialog.current.close()}>
      <form onSubmit={submit}>
        <h1 id="own-key-title">Run a request on your own key</h1>
        <p>
          This runs in your browser. Your key is sent only to Anthropic&apos;s API, is never stored, and is gone when you close this tab. The cost goes
          on your Anthropic account, and this job stops before it could pass <b>{cap}</b>.
        </p>

        <label htmlFor="own-key">Anthropic API key</label>
        <input id="own-key" ref={key} type="password" autoComplete="off" spellCheck={false} placeholder="sk-ant-…" onChange={(event) => setHasKey(event.target.value.trim() !== '')} />

        <label htmlFor="own-request">Request</label>
        <textarea id="own-request" rows={4} value={request} onChange={(event) => setRequest(event.target.value)} />

        {!reading.ok ? (
          <p className="problem">{reading.problem}</p>
        ) : reading.route === 'default' ? (
          <p className="reading">
            No team is named, so every team takes it in turn: <b>{stagesOf(reading.steps).map((stage) => stage.map(nameOf).join(' and ')).join(', then ')}</b>.
          </p>
        ) : (
          <ol className="reading">
            {reading.steps.map((step, i) => (
              <li key={i}>
                <b>{nameOf(step.team)}</b> {step.task}
              </li>
            ))}
          </ol>
        )}

        <div className="actions">
          <button type="button" onClick={() => dialog.current?.close()}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={!hasKey || !reading.ok}>
            Run it, up to {cap} on my key
          </button>
        </div>
        <p className="fine">
          Uses {company.model}. Teams have no tools that reach outside this page: they can ask to spend or send, and nothing happens unless a person does it.
        </p>
      </form>
    </dialog>
  );
}

/** Team ids grouped by stage, in order. */
function stagesOf(steps: Step[]): string[][] {
  const stages: string[][] = [];
  for (const step of steps) (stages[step.stage] ??= []).push(step.team);
  return stages;
}
