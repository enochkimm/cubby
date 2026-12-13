import { useEffect, useRef, useState } from 'react';
import type { Step } from '../../../src/request/read.ts';
import { readRequest } from '../../../src/request/read.ts';
import { SEARCHES_PER_JOB } from '../../../src/search/ledger.ts';
import type { Local, Offer } from '../local/session.ts';

interface Props {
  local: Local;
  /** The company on screen, which is the one offered first. */
  current: string;
  /** Called once the local app has started the run. */
  onStarted: (id: string, offer: Offer, request: string) => void;
  onClose: () => void;
  /** Opens on the key, for a run that failed because the key was not accepted. */
  forKey?: boolean;
}

/**
 * Where a request is started in the local app. It asks for a key first if there is none,
 * then for the request, and shows what the request will cost at most and which teams will
 * take it before anything is spent.
 *
 * A key typed here goes to the local app on this computer, which saves it and never sends
 * it back. It is held in the box only until it is saved, never in the page's state.
 */
export function StartDialog({ local, current, onStarted, onClose, forKey = false }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [changingKey, setChangingKey] = useState(forKey);
  // False when a key was saved without its service confirming it, which the request form says.
  const [confirmed, setConfirmed] = useState(true);

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  const close = () => dialog.current?.close();
  const needsKey = !local.session.keys.anthropic || changingKey;

  return (
    <dialog ref={dialog} className="reader start" aria-labelledby="start-title" onClose={onClose} onClick={(event) => event.target === dialog.current && close()}>
      {needsKey ? (
        <KeyForm
          local={local}
          replacing={local.session.keys.anthropic}
          onSaved={(checked) => {
            setConfirmed(checked);
            setChangingKey(false);
          }}
          onCancel={changingKey && !forKey ? () => setChangingKey(false) : close}
        />
      ) : (
        <RequestForm
          local={local}
          current={current}
          onCancel={close}
          unconfirmed={!confirmed}
          onChangeKey={() => setChangingKey(true)}
          onStarted={(id, offer, request) => {
            onStarted(id, offer, request);
            close();
          }}
        />
      )}
    </dialog>
  );
}

function KeyForm({ local, replacing, onSaved, onCancel }: { local: Local; replacing: boolean; onSaved: (checked: boolean) => void; onCancel: () => void }) {
  const key = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const value = key.current?.value.trim() ?? '';
    if (!value || saving) return;
    setSaving(true);
    setProblem('');
    local
      .saveKey('anthropic', value)
      .then((checked) => {
        if (key.current) key.current.value = '';
        onSaved(checked);
      })
      .catch((error: unknown) => setProblem(error instanceof Error ? error.message : String(error)))
      .finally(() => setSaving(false));
  };

  return (
    <form onSubmit={submit}>
      <h1 id="start-title">{replacing ? 'Change your Anthropic API key' : 'Add your Anthropic API key'}</h1>
      <p>
        cubby needs a key to run a request with a real model. It is checked with Anthropic, which costs nothing, then saved on this computer in a file called{' '}
        <code>.env</code> in the cubby folder, and is not shown again. It is sent to Anthropic and nowhere else.
      </p>

      <label htmlFor="start-key">Anthropic API key</label>
      <input id="start-key" ref={key} type="password" autoComplete="off" spellCheck={false} placeholder="sk-ant-…" aria-describedby={problem ? 'start-key-problem' : undefined} onChange={(event) => setTyped(event.target.value.trim() !== '')} />
      {problem && (
        <p id="start-key-problem" className="problem" role="alert">
          {problem}
        </p>
      )}

      <div className="actions">
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="primary" disabled={!typed || saving}>
          {saving ? 'Checking…' : 'Save key'}
        </button>
      </div>
      <p className="fine">
        A key comes from the{' '}
        <a href="https://platform.claude.com/" target="_blank" rel="noreferrer noopener">
          Claude Console
        </a>
        , under API keys. Runs are charged to that account.
      </p>
    </form>
  );
}

interface RequestProps {
  local: Local;
  current: string;
  onStarted: (id: string, offer: Offer, request: string) => void;
  onChangeKey: () => void;
  onCancel: () => void;
  /** True when the key was saved without Anthropic confirming it. */
  unconfirmed: boolean;
}

function RequestForm({ local, current, onStarted, onChangeKey, onCancel, unconfirmed }: RequestProps) {
  const offers = local.session.companies;
  const [chosen, setChosen] = useState(offers.some((o) => o.id === current) ? current : (offers[0]?.id ?? ''));
  const offer = offers.find((o) => o.id === chosen);
  const [request, setRequest] = useState('');
  const [starting, setStarting] = useState(false);
  const [problem, setProblem] = useState('');

  if (!offer) return <p className="problem">There is no company to run a request for.</p>;
  const { company } = offer;
  const reading = request.trim() ? readRequest(request, company) : null;
  const nameOf = (id: string) => company.teams.find((t) => t.id === id)?.name ?? id;
  const cap = `$${company.budget.perJobUsd.toFixed(2)}`;
  const searchers = company.teams.flatMap((team) => team.members.filter((member) => member.searchesWeb).map((member) => member.name));

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!reading?.ok || starting) return;
    setStarting(true);
    setProblem('');
    local
      .start(offer.id, request.trim())
      .then((id) => onStarted(id, offer, request.trim()))
      .catch((error: unknown) => {
        setProblem(error instanceof Error ? error.message : String(error));
        setStarting(false);
      });
  };

  return (
    <form onSubmit={submit}>
      <h1 id="start-title">Start a request</h1>
      {unconfirmed && (
        <p className="note" role="status">
          Your key is saved, but Anthropic could not be reached to check it. The first run will show whether it works.
        </p>
      )}

      {offers.length > 1 && (
        <>
          <label htmlFor="start-company">Company</label>
          <select id="start-company" value={chosen} onChange={(event) => setChosen(event.target.value)}>
            {offers.map((o) => (
              <option key={o.id} value={o.id}>
                {o.company.name}
              </option>
            ))}
          </select>
        </>
      )}

      <label htmlFor="start-request">What should {company.name} do?</label>
      <textarea id="start-request" rows={4} value={request} placeholder="Name teams to choose who works on it, or name none and every team takes it in turn." onChange={(event) => setRequest(event.target.value)} />

      {offer.presets.length > 0 && !request.trim() && (
        <ul className="presets" aria-label="Requests to start from">
          {offer.presets.map((preset) => (
            <li key={preset.label}>
              <button type="button" onClick={() => setRequest(preset.request)}>
                {preset.label}
              </button>
            </li>
          ))}
        </ul>
      )}

      {reading && !reading.ok ? (
        <p className="problem">{reading.problem}</p>
      ) : reading?.ok && reading.route === 'default' ? (
        <p className="reading">
          No team is named, so every team takes it in turn: <b>{stagesOf(reading.steps).map((stage) => stage.map(nameOf).join(' and ')).join(', then ')}</b>.
        </p>
      ) : reading?.ok ? (
        <ol className="reading">
          {reading.steps.map((step, i) => (
            <li key={i}>
              <b>{nameOf(step.team)}</b> {step.task}
            </li>
          ))}
        </ol>
      ) : null}

      <p>
        This can spend up to <b>{cap}</b> on your Anthropic account. The job is stopped before it could pass that.
      </p>
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}

      <div className="actions">
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="primary" disabled={!reading?.ok || starting}>
          {starting ? 'Starting…' : `Start, up to ${cap}`}
        </button>
      </div>
      <p className="fine">
        Uses {company.model}.{searchers.length > 0 ? ` ${searchers.join(' and ')} may search the web, at most ${SEARCHES_PER_JOB} times.` : ''} Your key is saved on this computer.{' '}
        <button type="button" className="quiet-link" onClick={onChangeKey}>
          Change it
        </button>
      </p>
    </form>
  );
}

/** Team ids grouped by stage, in order. */
function stagesOf(steps: Step[]): string[][] {
  const stages: string[][] = [];
  for (const step of steps) (stages[step.stage] ??= []).push(step.team);
  return stages;
}
