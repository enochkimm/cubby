import type { Approval } from '../../../src/approvals/gate.ts';
import type { JobStatus, Route, Stamped } from '../../../src/events.ts';
import type { Phase } from '../../../src/model/types.ts';
import type { Trouble } from '../../../src/trouble/plain.ts';

/** What one team member is doing right now, as far as the office needs to know. */
export type Activity = { kind: 'idle' } | { kind: 'working'; phase: Phase };

export interface SavedWork {
  team: string;
  title: string;
  file: string;
  status: 'done' | 'blocked';
}

/** A line in the activity feed beside the office. */
export interface FeedLine {
  team: string;
  who: string;
  text: string;
  /** The opening of what the member wrote, so the feed reads as people talking. */
  excerpt?: string;
  tone: 'plain' | 'rule' | 'saved' | 'approval';
}

/** One finished piece of work on its way from the team that made it to a team that builds on it. */
export interface Handoff {
  from: string;
  to: string;
  /** The coordinator who carries it, when the company has one. */
  by?: string;
}

/**
 * Everything the website shows about a job in progress. It is derived from the event stream
 * alone, so a live run and a replayed recording drive the office in exactly the same way.
 */
export interface OfficeState {
  status: 'waiting' | 'running' | 'finished';
  request: string;
  /** The teams this job goes through, in order. Teams with the same stage start from the same hand-off. */
  steps: { team: string; stage: number }[];
  /** How those teams were settled, once that is known: named by the request, chosen by the coordinator, or every team. */
  route: Route | null;
  /**
   * When the job started, when the team now at work started, and when the job ended, as the
   * events were stamped. They are what a clock on a run being made is worked out from.
   */
  times: { started: string | null; teamStarted: string | null; ended: string | null };
  /**
   * Whoever is working, or was the last to. It is kept through the short gaps between one
   * member finishing and the next starting, so the page always has someone to name.
   */
  speaker: { team: string; member: string; phase: Phase } | null;
  /**
   * Where the job is between its beginning and its end: a team is at work, or finished work
   * is on its way to the next team. Null before the first team starts and after the last.
   */
  moment: 'working' | 'handoff' | null;
  /** The team whose turn it is, if any. Its room is the busy one. */
  busyTeam: string | null;
  /** Teams that go after the busy one in the same stage, working from the same hand-off. */
  upNext: string[];
  /** Keyed by memberKey(team, name). Members not listed are idle. */
  activity: Record<string, Activity>;
  feed: FeedLine[];
  work: SavedWork[];
  approvals: Approval[];
  costUsd: number;
  /** Model calls and their cost so far, by team id. */
  spending: Record<string, { calls: number; usd: number }>;
  /** How the job ended, once it has. */
  result: { status: JobStatus; reason?: string; trouble?: Trouble; detail?: string } | null;
  /** Every hand-off so far, oldest first. The office acts on the ones it has not seen yet. */
  handoffs: Handoff[];
  /** Pictures made so far, by the team that asked for them. */
  images: { team: string; file: string; brief: string }[];
  /** What the job's cost is made of besides the model's writing. Both are inside `costUsd`. */
  extras: { searches: number; imagesUsd: number; imagesSkipped: number };
}

export const initialState: OfficeState = {
  status: 'waiting',
  request: '',
  steps: [],
  route: null,
  times: { started: null, teamStarted: null, ended: null },
  speaker: null,
  moment: null,
  busyTeam: null,
  upNext: [],
  activity: {},
  feed: [],
  work: [],
  approvals: [],
  costUsd: 0,
  spending: {},
  result: null,
  handoffs: [],
  images: [],
  extras: { searches: 0, imagesUsd: 0, imagesSkipped: 0 },
};

export function memberKey(team: string, name: string): string {
  return `${team}/${name}`;
}

const DID: Record<Phase, string> = {
  route: 'chose the teams',
  plan: 'split the work',
  part: 'finished a piece',
  draft: 'wrote the draft',
  review: 'reviewed the draft',
  revise: 'revised the draft',
  grade: 'graded the work',
  redo: 'reworked it',
  summary: 'wrote the summary',
};

/**
 * A line of Markdown as plain words, for places that show text as it is. A link becomes its
 * label, and marks for bold, italic and code are dropped.
 */
export function plainWords(text: string): string {
  return text
    .replace(/\[([^\]\n]+)\]\((?:https?:\/\/[^\s)]+)\)/g, '$1')
    .replace(/\*\*|__|`/g, '')
    .replace(/\s+([.,;:])/g, '$1');
}

/** The first line of real content in a reply, shortened to fit the feed and cut between words. */
export function excerptOf(text: string, limit = 150): string {
  const line =
    text
      .split('\n')
      .map((l) => plainWords(l.replace(/^[#>\-*\s]+/, '')).trim())
      .find((l) => l && !/^(?:verdict|grade)\s*:/i.test(l)) ?? '';
  if (line.length <= limit) return line;
  const cut = line.slice(0, limit - 1);
  // A line with no space near the end, such as a long link, is cut where the limit falls.
  const lastSpace = cut.lastIndexOf(' ');
  const kept = lastSpace > limit / 2 ? cut.slice(0, lastSpace) : cut;
  return `${kept.trimEnd().replace(/[,;:(“"]+$/u, '')}…`;
}

/** How many teams the coordinator chose, of how many it could have: "no team", "every team", "one team", "2 of the 6 teams". */
function chosenOf(chosen: number, offered: number): string {
  return chosen === 0 ? 'no team' : chosen >= offered ? 'every team' : chosen === 1 ? 'one team' : `${chosen} of the ${offered} teams`;
}

/** Applies one event. Pure, so the office can be tested without a browser. */
export function applyEvent(state: OfficeState, event: Stamped): OfficeState {
  const say = (line: FeedLine): FeedLine[] => [...state.feed, line];

  switch (event.type) {
    case 'job-started':
      return { ...initialState, status: 'running', request: event.request, steps: event.steps.map((step) => ({ team: step.team, stage: step.stage })), times: { started: event.at, teamStarted: null, ended: null } };

    case 'routed':
      return {
        ...state,
        route: event.route,
        // When the coordinator chose the teams, the job goes on with those and no others.
        ...(event.steps ? { steps: event.steps.map((step) => ({ team: step.team, stage: step.stage })) } : {}),
        speaker: null,
        activity: {},
        feed: say({
          team: '',
          who: event.by ?? 'Routed',
          text:
            event.route === 'chosen'
              ? `read the request, which names no team, and chose ${chosenOf(event.steps?.length ?? 0, state.steps.length)} for it`
              : event.route === 'default'
                ? 'sent the request round every team, since it names none'
                : 'sent the request to the teams it names, in that order',
          ...(event.why ? { excerpt: excerptOf(event.why) } : {}),
          tone: 'plain',
        }),
      };

    case 'step-started':
      return { ...state, busyTeam: event.team, upNext: event.upNext, activity: {}, speaker: null, moment: 'working', times: { ...state.times, teamStarted: event.at } };

    case 'speaking':
      return {
        ...state,
        speaker: { team: event.team, member: event.member, phase: event.phase },
        activity: { ...state.activity, [memberKey(event.team, event.member)]: { kind: 'working', phase: event.phase } },
      };

    case 'spoke':
      return {
        ...state,
        activity: { ...state.activity, [memberKey(event.team, event.member)]: { kind: 'idle' } },
        // A review, a grade or a choice of teams is shown by the event that follows it.
        feed: event.phase === 'review' || event.phase === 'grade' || event.phase === 'route' ? state.feed : say({ team: event.team, who: event.member, text: DID[event.phase], excerpt: excerptOf(event.text), tone: 'plain' }),
      };

    case 'rule-broken':
      return {
        ...state,
        feed: [
          ...state.feed,
          ...event.violations.map((v): FeedLine => ({
            team: event.team,
            who: 'House rule',
            text: event.stage === 'draft' ? `${v.message} Sent back to the lead.` : `${v.message} Still broken after revision.`,
            tone: 'rule',
          })),
        ],
      };

    case 'reviewed':
      return {
        ...state,
        feed: say({
          team: event.team,
          who: event.member,
          text: event.verdict === 'approve' ? 'approved the draft' : 'asked for changes',
          ...(event.notes ? { excerpt: excerptOf(event.notes) } : {}),
          tone: 'plain',
        }),
      };

    case 'graded':
      return {
        ...state,
        feed: say({
          team: event.team,
          who: event.by,
          text: event.verdict === 'pass' ? 'graded the work: pass' : 'graded the work and sent it back once',
          ...(event.notes ? { excerpt: excerptOf(event.notes) } : {}),
          tone: 'plain',
        }),
      };

    case 'searched':
      return {
        ...state,
        extras: { ...state.extras, searches: state.extras.searches + event.queries.length },
        feed: say({
          team: event.team,
          who: event.member,
          text: `searched the web ${event.queries.length === 1 ? 'once' : `${event.queries.length} times`} and was shown ${event.found} ${event.found === 1 ? 'page' : 'pages'}`,
          excerpt: excerptOf(event.queries.map((query) => `“${query}”`).join(', ')),
          tone: 'plain',
        }),
      };

    case 'image-made':
      return {
        ...state,
        images: [...state.images, { team: event.team, file: event.file, brief: event.brief }],
        extras: { ...state.extras, imagesUsd: state.extras.imagesUsd + event.usd },
        feed: say({ team: event.team, who: 'Image made', text: `for $${event.usd.toFixed(2)}`, excerpt: excerptOf(event.brief), tone: 'saved' }),
      };

    case 'image-skipped':
      return { ...state, extras: { ...state.extras, imagesSkipped: state.extras.imagesSkipped + 1 }, feed: say({ team: event.team, who: 'Image not made', text: event.reason, tone: 'rule' }) };

    case 'work-saved':
      return {
        ...state,
        work: [...state.work, { team: event.team, title: event.title, file: event.file, status: event.status }],
        feed: say({ team: event.team, who: 'Saved', text: event.title, tone: 'saved' }),
      };

    case 'approval-asked':
      return {
        ...state,
        approvals: [...state.approvals, event.approval],
        feed: say({ team: event.team, who: 'Needs approval', text: plainWords(event.approval.what), tone: 'approval' }),
      };

    case 'cost': {
      const before = state.spending[event.team] ?? { calls: 0, usd: 0 };
      return { ...state, costUsd: event.totalUsd, spending: { ...state.spending, [event.team]: { calls: before.calls + 1, usd: before.usd + event.usd } } };
    }

    case 'job-finished':
      return {
        ...state,
        status: 'finished',
        busyTeam: null,
        upNext: [],
        activity: {},
        speaker: null,
        moment: null,
        times: { ...state.times, ended: event.at },
        result: { status: event.status, ...(event.reason ? { reason: event.reason } : {}), ...(event.trouble ? { trouble: event.trouble } : {}), ...(event.detail ? { detail: event.detail } : {}) },
      };

    case 'handed-off':
      return { ...state, moment: 'handoff', handoffs: [...state.handoffs, { from: event.from, to: event.to, ...(event.by ? { by: event.by } : {}) }] };

    case 'assigned':
      return state;
  }
}
