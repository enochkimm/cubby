import { useEffect, useRef, useState } from 'react';
import { MIN_JOB_USD, estimateJob, estimateSeconds, modelFor, modelName, modelsOf } from '../../../src/cost/estimate.ts';
import { PROVIDERS, providerOf } from '../../../src/model/provider.ts';
import type { Provider } from '../../../src/model/provider.ts';
import { aboutMinutes } from '../../../src/words.ts';
import { MOST_PICTURES } from '../../../src/local/limits.ts';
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
  /** Opens on this provider's key, for a run that failed because the key was not accepted. */
  forKey?: Provider;
}

type KeyName = Provider | 'higgsfield';

const MAKERS: Provider[] = ['anthropic', 'openai'];

/** What has been filled in so far. Kept here so a detour to save a key does not lose it. */
interface Draft {
  company: string;
  request: string;
  /** The spending limit as typed, which may not be a number yet. */
  limit: string;
  pictures: number;
  /** Whose models are listed, or null until the person says, when it is whoever there is a key for. */
  maker: Provider | null;
  /** The model the person picked, or null while the form is choosing one to fit the limit. */
  model: string | null;
}

/**
 * Where a request is started in the local app. It asks for a key first if there is none,
 * then for the request, and shows which teams will take it and what it is likely to cost
 * with each model before anything is spent. A key from either model provider will do.
 *
 * A key typed here goes to the local app on this computer, which saves it and never sends
 * it back. It is held in the box only until it is saved, never in the page's state.
 */
export function StartDialog({ local, current, onStarted, onClose, forKey }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const offers = local.session.companies;
  const first = offers.find((o) => o.id === current) ?? offers[0];
  const [draft, setDraft] = useState<Draft>({ company: first?.id ?? '', request: '', limit: (first?.company.budget.perJobUsd ?? 0.25).toFixed(2), pictures: 0, maker: null, model: null });
  const { keys } = local.session;
  const hasModelKey = keys.anthropic || keys.openai;
  // The key being asked for, when the form has stepped aside for one.
  const [asking, setAsking] = useState<KeyName | null>(forKey ?? (hasModelKey ? null : 'anthropic'));
  // The provider whose key was saved without its service confirming it, which the request form says.
  const [unconfirmed, setUnconfirmed] = useState<Provider | null>(null);

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  const close = () => dialog.current?.close();
  // Without a key for a model there is no request form to go back to, so Cancel closes.
  const back = hasModelKey && !forKey ? () => setAsking(null) : close;

  return (
    <dialog ref={dialog} className="reader start" aria-labelledby="start-title" onClose={onClose} onClick={(event) => event.target === dialog.current && close()}>
      {asking ? (
        <KeyForm
          key={asking}
          local={local}
          which={asking}
          replacing={keys[asking]}
          onSaved={(checked) => {
            if (asking !== 'higgsfield') {
              setUnconfirmed(checked ? null : asking);
              // The key just saved is the one the person means to use, so its models are shown.
              setDraft((was) => ({ ...was, maker: asking, model: null }));
            }
            setAsking(null);
          }}
          onCancel={back}
          {...(hasModelKey || asking === 'higgsfield' ? {} : { onOther: () => setAsking(asking === 'anthropic' ? 'openai' : 'anthropic') })}
        />
      ) : (
        <RequestForm
          local={local}
          draft={draft}
          change={(part) => setDraft((was) => ({ ...was, ...part }))}
          unconfirmed={unconfirmed}
          onCancel={close}
          onAskKey={setAsking}
          onStarted={(id, offer, request) => {
            onStarted(id, offer, request);
            close();
          }}
        />
      )}
    </dialog>
  );
}

/** The words that differ between the keys the app can save. */
const KEY_WORDS = {
  anthropic: {
    name: 'Anthropic API key',
    short: 'Anthropic',
    placeholder: 'sk-ant-…',
    why: 'cubby needs a key to run a request with a real model. It is checked with Anthropic, which costs nothing, then saved on this computer',
    goes: 'It is sent to Anthropic and nowhere else.',
  },
  openai: {
    name: 'OpenAI API key',
    short: 'OpenAI',
    placeholder: 'sk-…',
    why: 'cubby needs a key to run a request with a real model. It is checked with OpenAI, which costs nothing, then saved on this computer',
    goes: 'It is sent to OpenAI and nowhere else.',
  },
  higgsfield: {
    name: 'Higgsfield key',
    short: 'Higgsfield',
    placeholder: 'key-id:key-secret',
    why: 'Pictures are made by Higgsfield, a separate service with an account of its own. Its key is two parts joined by a colon. It is saved on this computer',
    goes: 'It is sent to Higgsfield and nowhere else.',
  },
} as const;

interface KeyProps {
  local: Local;
  which: KeyName;
  replacing: boolean;
  onSaved: (checked: boolean) => void;
  onCancel: () => void;
  /** Asks for the other provider's key in place of this one. Given only while there is no key for any model. */
  onOther?: () => void;
}

function KeyForm({ local, which, replacing, onSaved, onCancel, onOther }: KeyProps) {
  const key = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  const words = KEY_WORDS[which];

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const value = key.current?.value.trim() ?? '';
    if (!value || saving) return;
    setSaving(true);
    setProblem('');
    local
      .saveKey(which, value)
      .then((checked) => {
        if (key.current) key.current.value = '';
        onSaved(checked);
      })
      .catch((error: unknown) => {
        setProblem(error instanceof Error ? error.message : String(error));
        setSaving(false);
      });
  };

  return (
    <form onSubmit={submit}>
      <h1 id="start-title">
        {replacing ? 'Change your' : which === 'higgsfield' ? 'Add a' : 'Add your'} {words.name}
      </h1>
      <p>
        {words.why} in a file called <code>.env</code> in the cubby folder, and is not shown again. {words.goes}
      </p>

      <label htmlFor="start-key">{words.name}</label>
      <input id="start-key" ref={key} type="password" autoComplete="off" spellCheck={false} placeholder={words.placeholder} aria-describedby={problem ? 'start-key-problem' : undefined} onChange={(event) => setTyped(event.target.value.trim() !== '')} />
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
          {saving ? (which === 'higgsfield' ? 'Saving…' : 'Checking…') : 'Save key'}
        </button>
      </div>
      {which === 'anthropic' ? (
        <p className="fine">
          A key comes from the{' '}
          <a href="https://platform.claude.com/" target="_blank" rel="noreferrer noopener">
            Claude Console
          </a>
          , under API keys. Runs are charged to that account.
        </p>
      ) : which === 'openai' ? (
        <p className="fine">
          A key comes from{' '}
          <a href="https://platform.openai.com/api-keys" target="_blank" rel="noreferrer noopener">
            OpenAI's platform
          </a>
          , under API keys. Runs are charged to that account.
        </p>
      ) : (
        <p className="fine">
          A key comes from your{' '}
          <a href="https://higgsfield.ai" target="_blank" rel="noreferrer noopener">
            Higgsfield
          </a>{' '}
          account. Each picture is charged there, at about ${local.session.pictureUsd.toFixed(2)}. cubby cannot check this key until the first picture is asked for.
        </p>
      )}
      {onOther && (
        <p className="fine">
          Have {which === 'anthropic' ? 'an OpenAI' : 'an Anthropic'} key instead?{' '}
          <button type="button" className="quiet-link" onClick={onOther}>
            Use that
          </button>
        </p>
      )}
    </form>
  );
}

interface RequestProps {
  local: Local;
  draft: Draft;
  change: (part: Partial<Draft>) => void;
  onStarted: (id: string, offer: Offer, request: string) => void;
  onAskKey: (which: KeyName) => void;
  onCancel: () => void;
  /** The provider whose key was saved without it confirming the key, if that happened. */
  unconfirmed: Provider | null;
}

const dollars = (usd: number) => `$${usd.toFixed(2)}`;

function RequestForm({ local, draft, change, onStarted, onAskKey, onCancel, unconfirmed }: RequestProps) {
  const offers = local.session.companies;
  const offer = offers.find((o) => o.id === draft.company);
  const [starting, setStarting] = useState(false);
  const [problem, setProblem] = useState('');

  if (!offer) return <p className="problem">There is no company to run a request for.</p>;
  const { company } = offer;
  const request = draft.request;
  const reading = request.trim() ? readRequest(request, company) : null;
  const steps = reading?.ok ? reading.steps : null;
  const nameOf = (id: string) => company.teams.find((t) => t.id === id)?.name ?? id;
  const searchers = company.teams.flatMap((team) => team.members.filter((member) => member.searchesWeb).map((member) => member.name));
  // When the request names no team, the coordinator picks them once the job has started, so
  // what is known beforehand is the most the job could cost: every team.
  const chooser = reading?.ok && reading.route === 'default' ? (company.teams.find((team) => team.kind === 'front-desk')?.members[0]?.name ?? null) : null;

  // The limit is typed, so it is text until it is a figure in range.
  const monthCap = company.budget.perMonthUsd;
  const limit = Number(draft.limit);
  const limitOk = draft.limit.trim() !== '' && limit >= MIN_JOB_USD && limit <= monthCap;
  const left = Math.max(0, monthCap - offer.monthUsd);

  const pictureUsd = local.session.pictureUsd;
  const paints = steps?.some((step) => company.teams.find((t) => t.id === step.team)?.members.some((member) => member.makesImages)) ?? true;
  const pictures = draft.pictures;
  const { keys } = local.session;
  const needsPictureKey = pictures > 0 && !keys.higgsfield;

  // Whose models are listed: the person's choice, or else the company's own maker if there
  // is a key for it, or else whichever maker there is a key for.
  const own = providerOf(company.model);
  const maker = draft.maker ?? (keys[own] ? own : (MAKERS.find((m) => keys[m]) ?? own));
  const models = modelsOf(maker);
  const needsModelKey = !keys[maker];

  const estimate = (model: string) => (steps ? estimateJob({ company, steps, model, pictures, pictureUsd }) : null);
  // Until the person picks a model, the form picks the most capable one that fits the limit.
  const fitted = steps && limitOk ? modelFor(limit, { company, steps, pictures, pictureUsd }, maker) : maker === own ? company.model : (models[0]?.id ?? company.model);
  const model = draft.model ?? fitted;
  const expected = estimate(model);
  const over = expected && limitOk && expected.usd > limit;
  // How long the wait is likely to be. The figures are Haiku's, so the line says what little is known of the others.
  const wait = steps ? aboutMinutes(estimateSeconds({ company, steps, pictures }, chooser !== null)) : null;

  // The keys there are, which are the ones that can be changed from the foot of the form.
  const saved = (['anthropic', 'openai', 'higgsfield'] as const).filter((name) => keys[name]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!reading?.ok || !limitOk || needsPictureKey || needsModelKey || starting) return;
    setStarting(true);
    setProblem('');
    local
      .start(offer.id, request.trim(), { limitUsd: limit, model, pictures })
      .then((id) => onStarted(id, { ...offer, company: { ...company, model, budget: { ...company.budget, perJobUsd: limit } } }, request.trim()))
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
          Your key is saved, but {PROVIDERS[unconfirmed].name} could not be reached to check it. The first run will show whether it works.
        </p>
      )}

      {offers.length > 1 && (
        <>
          <label htmlFor="start-company">Company</label>
          <select id="start-company" value={draft.company} onChange={(event) => change({ company: event.target.value, maker: null, model: null })}>
            {offers.map((o) => (
              <option key={o.id} value={o.id}>
                {o.company.name}
              </option>
            ))}
          </select>
        </>
      )}

      <label htmlFor="start-request">What should {company.name} do?</label>
      <textarea id="start-request" rows={3} value={request} placeholder="Name teams to choose who works on it, or name none and every team takes it in turn." onChange={(event) => change({ request: event.target.value })} />

      {offer.presets.length > 0 && !request.trim() && (
        <ul className="presets" aria-label="Requests to start from">
          {offer.presets.map((preset) => (
            <li key={preset.label}>
              <button type="button" onClick={() => change({ request: preset.request })}>
                {preset.label}
              </button>
            </li>
          ))}
        </ul>
      )}

      {reading && !reading.ok ? (
        <p className="problem">{reading.problem}</p>
      ) : reading?.ok && reading.route === 'default' && chooser ? (
        <p className="reading">
          No team is named, so <b>{chooser} will read it and choose the teams it needs</b>. That is the first thing the job does.
        </p>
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

      {/* What the run may spend, and on what. The figures beside each model are estimates; the limit is what holds. */}
      <div className="terms">
        <div className="field">
          <label htmlFor="start-limit">Spending limit</label>
          <div className="money">
            <span aria-hidden="true">$</span>
            <input
              id="start-limit"
              type="number"
              inputMode="decimal"
              min={MIN_JOB_USD}
              max={monthCap}
              step={0.05}
              value={draft.limit}
              aria-describedby="start-limit-hint"
              aria-invalid={!limitOk}
              onChange={(event) => change({ limit: event.target.value })}
            />
          </div>
        </div>
        <div className="field">
          <label htmlFor="start-pictures">Pictures</label>
          <input
            id="start-pictures"
            type="number"
            inputMode="numeric"
            min={0}
            max={MOST_PICTURES}
            step={1}
            value={pictures}
            aria-describedby="start-pictures-hint"
            onChange={(event) => change({ pictures: Math.max(0, Math.min(MOST_PICTURES, Math.round(Number(event.target.value) || 0))) })}
          />
        </div>
        <p id="start-limit-hint" className={limitOk ? 'hint' : 'hint problem'}>
          {limitOk
            ? `The job is stopped before it could pass this. This month so far: ${dollars(offer.monthUsd)} of ${dollars(monthCap)}.`
            : `Set a limit from ${dollars(MIN_JOB_USD)} to ${dollars(monthCap)}, this company's limit for a month.`}
        </p>
        <p id="start-pictures-hint" className="hint">
          {pictures === 0
            ? 'None will be made. A picture is about ' + dollars(pictureUsd) + ', inside the limit.'
            : !paints
              ? 'No team on this request makes pictures, so none will be made.'
              : `At most ${pictures}, about ${dollars(pictureUsd)} each, inside the limit.`}
        </p>
      </div>
      {needsPictureKey && (
        <p className="note">
          Pictures need a Higgsfield key, and none is saved.{' '}
          <button type="button" className="quiet-link" onClick={() => onAskKey('higgsfield')}>
            Add one
          </button>{' '}
          or set pictures to 0.
        </p>
      )}

      <fieldset className="models">
        <legend>Model</legend>
        {/* Whose models to choose from. Each maker has a key of its own. */}
        <div className="makers" role="group" aria-label="Whose models">
          {MAKERS.map((m) => (
            <button key={m} type="button" aria-pressed={m === maker} onClick={() => change({ maker: m, model: null })}>
              {PROVIDERS[m].name}
            </button>
          ))}
        </div>
        {needsModelKey && (
          <p className="note">
            These need an {PROVIDERS[maker].name} API key, and none is saved.{' '}
            <button type="button" className="quiet-link" onClick={() => onAskKey(maker)}>
              Add one
            </button>
          </p>
        )}
        {maker === 'openai' && (
          <p className="note">
            Not yet run with a real OpenAI key. cubby has only been tested with a stand-in for OpenAI, so a first run may fail, and its cost figures have not been checked against a real bill.
          </p>
        )}
        {models.map((offered) => {
          const cost = estimate(offered.id);
          const fits = cost && limitOk ? cost.usd <= limit : null;
          return (
            <label key={offered.id} className={offered.id === model ? 'chosen' : undefined}>
              <input type="radio" name="start-model" value={offered.id} checked={offered.id === model} onChange={() => change({ model: offered.id })} />
              <b>{offered.name}</b>
              <span>{cost ? `${chooser ? 'up to about' : 'about'} ${dollars(cost.usd)}` : ''}</span>
              <small>{fits === null ? '' : fits ? (offered.id === fitted && draft.model === null ? 'Picked to fit your limit' : 'Fits your limit') : 'Over your limit'}</small>
            </label>
          );
        })}
        <p className="hint">
          {!steps
            ? 'Type a request to see what each is likely to cost.'
            : chooser
              ? `Each figure is a guess at the most this could cost, if ${chooser} sends it to every team. Fewer teams cost less. The guesses come from what recorded runs used with Claude Haiku.`
              : `Each figure is a guess for this request, from what recorded runs used with Claude Haiku. ${maker === 'openai' ? "OpenAI's models may read and write a different amount." : 'The other models may write more or less.'}`}
        </p>
      </fieldset>

      {wait && (
        <p className="wait">
          {chooser ? `Takes up to ${wait} if ${chooser} sends it to every team, and less with fewer.` : `Takes ${wait}.`} That is what runs with Claude Haiku have
          taken. {maker === 'openai' ? 'No run with an OpenAI model has been timed.' : 'In the one run of each that was timed, Sonnet took about as long, and Opus and Fable nearly twice as long.'}
        </p>
      )}

      {over && expected && (
        <p className="note" role="status">
          {chooser ? 'With every team, this' : 'This'} request usually costs about {dollars(expected.usd)} with {modelName(model)}, which is over your limit.
          It can still start, and will stop when it reaches {dollars(limit)}.
        </p>
      )}
      {limitOk && limit > left && (
        <p className="note" role="status">
          {dollars(left)} is left of this month's {dollars(monthCap)}, so the job would stop there.
        </p>
      )}
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}

      <p className="fine">
        {searchers.length > 0 ? `${searchers.join(' and ')} may search the web, at most ${SEARCHES_PER_JOB} times. ` : ''}Your keys are saved on this computer.{' '}
        {saved.map((name, at) => (
          <span key={name}>
            {at === 0 ? '' : at === saved.length - 1 ? ' or ' : ', '}
            <button type="button" className="quiet-link" onClick={() => onAskKey(name)}>
              {at === 0 ? 'Change ' : ''}the {KEY_WORDS[name].short} key
            </button>
          </span>
        ))}
      </p>
      {/* Kept in view at the foot of the form, however long the form above it grows. */}
      <div className="actions foot">
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="primary" disabled={!reading?.ok || !limitOk || needsPictureKey || needsModelKey || starting}>
          {starting ? 'Starting…' : `Start, up to ${limitOk ? dollars(limit) : '…'}`}
        </button>
      </div>
    </form>
  );
}

/** Team ids grouped by stage, in order. */
function stagesOf(steps: Step[]): string[][] {
  const stages: string[][] = [];
  for (const step of steps) (stages[step.stage] ??= []).push(step.team);
  return stages;
}
