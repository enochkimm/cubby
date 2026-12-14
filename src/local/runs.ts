import fs from 'node:fs';
import path from 'node:path';
import { ApprovalGate } from '../approvals/gate.ts';
import type { Company } from '../company/types.ts';
import { MIN_JOB_USD, isOffered } from '../cost/estimate.ts';
import { CostLog } from '../cost/log.ts';
import type { Stamped } from '../events.ts';
import type { ImageMaker } from '../images/types.ts';
import { newJobId } from '../job/run.ts';
import type { Model } from '../model/types.ts';
import { listed } from '../record/listed.ts';
import { MOST_PICTURES } from './limits.ts';
import { makeRecording } from '../record/make.ts';
import type { RecordedWork, Recording, RunSummary } from '../recording.ts';
import { readRequest } from '../request/read.ts';
import { fileStore } from '../store/files.ts';
import { localDay } from '../time.ts';
import { workspaceFor } from '../workspace/paths.ts';

/** A company the app can run requests for, with a few requests to start from. */
export interface Offer {
  /** A short name for the address bar and the page, such as "game-studio". */
  id: string;
  company: Company;
  presets: { label: string; request: string }[];
}

/** One thing that happened in a run, with the piece of work when the event is one being saved. */
export interface Followed {
  event: Stamped;
  saved?: RecordedWork;
}

export interface LocalOptions {
  offers: Offer[];
  /** The folder real runs are kept under. Each company gets a folder of its own inside it. */
  workspace: string;
  /**
   * The way to reach whoever makes the model a run will use. Called at the start of each
   * run, so that a key saved a moment ago is the one used.
   */
  model: (model: string) => Model;
  /** The images add-on, limited to this many pictures, or nothing when it is off or has no key. */
  images?: (most: number) => ImageMaker | undefined;
  /** What one picture is expected to cost, for the estimate the page shows before a run. */
  pictureUsd?: number;
  /** Says why a run with this model cannot start yet, such as a missing key, or null when it can. */
  notReady?: (model: string) => string | null;
  now?: () => Date;
}

/** What a person may set for one run, beside the request itself. Anything left out is the company's own. */
export interface Choices {
  /** The most pictures to make. Nought, the default, makes none. */
  pictures?: number;
  /** The most this run may spend, in place of the company's per-job cap. */
  limitUsd?: number;
  /** The model to use, in place of the company's own. */
  model?: string;
}

/** Something wrong with what was asked for, in words for the page to show. */
export class Refused extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Ids and file names arrive in addresses, so only the plain characters cubby itself uses are let through. */
const PLAIN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/u;

type Listener = (item: Followed | null) => void;

/**
 * The runs the local app starts and keeps.
 *
 * One run at a time: the cost caps are only exact while calls are made one after another
 * (see cost/meter.ts). A run is told to whoever is following it as it happens, and when it
 * ends it is saved as a recording in the company's workspace, in the same shape as the
 * recordings the public site replays, so the page shows both the same way.
 */
export class LocalRuns {
  private readonly options: LocalOptions;
  private current: { id: string; company: string; request: string; model: string; limitUsd: number; items: Followed[]; listeners: Set<Listener>; over: boolean } | null = null;

  constructor(options: LocalOptions) {
    this.options = options;
  }

  offers(): Offer[] {
    return this.options.offers;
  }

  /** What a company has spent on real runs so far this calendar month, which counts against its monthly cap. */
  spentThisMonth(companyId: string): number {
    const offer = this.options.offers.find((o) => o.id === companyId);
    if (!offer) return 0;
    const now = this.options.now ?? (() => new Date());
    return new CostLog(fileStore(workspaceFor(offer.company, 'real', this.options.workspace))).spentInMonth(now());
  }

  /** What one picture is expected to cost. */
  pictureUsd(): number {
    return this.options.pictureUsd ?? 0.1;
  }

  /** The run in progress, if there is one: enough for a page opened part-way through to pick it up. */
  running(): { id: string; company: string; request: string; model: string; limitUsd: number } | null {
    const run = this.current;
    return run && !run.over ? { id: run.id, company: run.company, request: run.request, model: run.model, limitUsd: run.limitUsd } : null;
  }

  /**
   * Starts a run and returns its id at once. The work goes on after this returns, and
   * `follow` is how to watch it. Pressing Start in the page is the person approving the
   * spend, up to the cap they were shown.
   */
  start(companyId: string, request: string, choices: Choices = {}): string {
    const offer = this.options.offers.find((o) => o.id === companyId);
    if (!offer) throw new Refused(400, 'There is no such company here.');
    if (this.running()) throw new Refused(409, 'A run is already going. Wait for it to finish.');
    const text = request.trim();
    if (!text) throw new Refused(400, 'Type what you want the company to do.');
    if (text.length > 2000) throw new Refused(400, 'That request is too long. Keep it under 2,000 characters.');
    const reading = readRequest(text, offer.company);
    if (!reading.ok) throw new Refused(400, reading.problem);

    // The run gets a copy of the company with the person's choices in it, so the caps the
    // engine checks, and the recording that is kept, are the ones they were shown.
    const { budget } = offer.company;
    const limitUsd = choices.limitUsd ?? budget.perJobUsd;
    if (!(limitUsd >= MIN_JOB_USD && limitUsd <= budget.perMonthUsd)) {
      throw new Refused(400, `The spending limit has to be between $${MIN_JOB_USD.toFixed(2)} and $${budget.perMonthUsd.toFixed(2)}, which is this company's limit for a month.`);
    }
    const model = choices.model ?? offer.company.model;
    if (model !== offer.company.model && !isOffered(model)) throw new Refused(400, 'That is not a model cubby can price, so it cannot keep the run inside its limit.');
    const notReady = this.options.notReady?.(model);
    if (notReady) throw new Refused(400, notReady);
    const pictures = choices.pictures ?? 0;
    if (!Number.isInteger(pictures) || pictures < 0 || pictures > MOST_PICTURES) throw new Refused(400, `Pictures can be from 0 to ${MOST_PICTURES}.`);
    const images = pictures > 0 ? this.options.images?.(pictures) : undefined;
    if (pictures > 0 && !images) throw new Refused(400, 'Pictures need a Higgsfield key. Add one, or set pictures to 0.');
    const company: Company = { ...offer.company, model, budget: { ...budget, perJobUsd: limitUsd } };

    const now = this.options.now ?? (() => new Date());
    const id = newJobId(text, now());
    const workspace = workspaceFor(company, 'real', this.options.workspace);
    const store = fileStore(workspace);
    const gate = new ApprovalGate(store);
    const approval = gate.ask({ kind: 'run', job: id, what: text, usd: company.budget.perJobUsd });
    gate.decide(approval.id, 'approved', 'the local app (Start button)');

    const run = { id, company: offer.id, request: text, model, limitUsd, items: [] as Followed[], listeners: new Set<Listener>(), over: false };
    this.current = run;
    const tell = (item: Followed | null) => {
      if (item) run.items.push(item);
      for (const listener of run.listeners) listener(item);
    };

    const folder = path.join(workspace.root, 'recordings');
    void makeRecording({
      company,
      summary: { id, company: offer.id, companyName: company.name, label: text.length > 70 ? `${text.slice(0, 67)}…` : text, request: text, source: { kind: 'model', model: company.model, recordedOn: localDay(now()) }, local: true },
      model: this.options.model(model),
      store,
      work: {
        read: (file) => fs.readFileSync(file, 'utf8'),
        path: (file) => path.relative(workspace.root, file).split(path.sep).join('/'),
        bytes: (file) => fs.readFileSync(file),
      },
      pictures: { folder: path.join(folder, id), as: (name) => name },
      ...(images ? { images } : {}),
      jobId: id,
      runApproval: approval.id,
      ...(this.options.now ? { now: this.options.now } : {}),
      onEvent: (event, saved) => tell(saved ? { event, saved } : { event }),
    })
      .then((recording) => {
        fs.mkdirSync(folder, { recursive: true });
        fs.writeFileSync(path.join(folder, `${id}.json`), `${JSON.stringify(recording, null, 1)}\n`);
      })
      .catch((error: unknown) => {
        // The job reports its own failures as events. Reaching here means the run could not
        // be kept, which the terminal the app was started from is the place to say.
        console.error(`  The run ${id} could not be saved: ${error instanceof Error ? error.message : String(error)}`);
      })
      .finally(() => {
        run.over = true;
        tell(null);
      });

    return id;
  }

  /**
   * Tells `listener` everything the run has done so far and then each thing as it happens,
   * ending with null when the run is over. Only the run in progress, or the last one this
   * app ran, can be followed: older ones are read whole with `read`. Returns how to stop
   * listening, or null if there is no such run to follow.
   */
  follow(id: string, listener: Listener): (() => void) | null {
    const run = this.current;
    if (!run || run.id !== id) return null;
    for (const item of run.items) listener(item);
    if (run.over) {
      listener(null);
      return () => undefined;
    }
    run.listeners.add(listener);
    return () => run.listeners.delete(listener);
  }

  /** Every run kept on this computer, newest first. */
  list(): RunSummary[] {
    const found: { summary: RunSummary; started: string }[] = [];
    for (const offer of this.options.offers) {
      const folder = this.folderOf(offer);
      if (!fs.existsSync(folder)) continue;
      for (const file of fs.readdirSync(folder)) {
        if (!file.endsWith('.json')) continue;
        const recording = JSON.parse(fs.readFileSync(path.join(folder, file), 'utf8')) as Recording;
        found.push({ summary: { ...listed(recording), local: true }, started: recording.job.startedAt });
      }
    }
    return found.sort((a, b) => b.started.localeCompare(a.started)).map((run) => run.summary);
  }

  read(id: string): Recording | null {
    const file = this.find(id, `${id}.json`);
    return file ? (JSON.parse(fs.readFileSync(file, 'utf8')) as Recording) : null;
  }

  /** A picture a run made, by the name its work calls it. */
  picture(id: string, name: string): Uint8Array | null {
    if (!PLAIN.test(name)) return null;
    const file = this.find(id, path.join(id, name));
    return file ? fs.readFileSync(file) : null;
  }

  private folderOf(offer: Offer): string {
    return path.join(workspaceFor(offer.company, 'real', this.options.workspace).root, 'recordings');
  }

  private find(id: string, inside: string): string | null {
    if (!PLAIN.test(id)) return null;
    for (const offer of this.options.offers) {
      const file = path.join(this.folderOf(offer), inside);
      if (fs.existsSync(file) && fs.statSync(file).isFile()) return file;
    }
    return null;
  }
}
