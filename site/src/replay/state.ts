import type { Approval } from '../../../src/approvals/gate.ts';
import type { JobStatus, Stamped } from '../../../src/events.ts';
import type { Phase } from '../../../src/model/types.ts';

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

/**
 * Everything the website shows about a job in progress. It is derived from the event stream
 * alone, so a live run and a replayed recording drive the office in exactly the same way.
 */
export interface OfficeState {
  status: 'waiting' | 'running' | 'finished';
  request: string;
  /** The team whose turn it is, if any. Its room is the busy one. */
  busyTeam: string | null;
  /** Keyed by memberKey(team, name). Members not listed are idle. */
  activity: Record<string, Activity>;
  feed: FeedLine[];
  work: SavedWork[];
  approvals: Approval[];
  costUsd: number;
  /** Model calls and their cost so far, by team id. */
  spending: Record<string, { calls: number; usd: number }>;
  /** How the job ended, once it has. */
  result: { status: JobStatus; reason?: string } | null;
  /** The latest hand-off between teams. `count` goes up each time, so the office can tell a new one from the last. */
  handoff: { from: string; to: string; count: number } | null;
}

export const initialState: OfficeState = {
  status: 'waiting',
  request: '',
  busyTeam: null,
  activity: {},
  feed: [],
  work: [],
  approvals: [],
  costUsd: 0,
  spending: {},
  result: null,
  handoff: null,
};

export function memberKey(team: string, name: string): string {
  return `${team}/${name}`;
}

const DID: Record<Phase, string> = {
  plan: 'split the work',
  part: 'finished a piece',
  draft: 'wrote the draft',
  review: 'reviewed the draft',
  revise: 'revised the draft',
};

/** The first line of real content in a reply, shortened to fit the feed. */
export function excerptOf(text: string, limit = 150): string {
  const line =
    text
      .split('\n')
      .map((l) => l.replace(/^[#>\-*\s]+/, '').replace(/\*\*/g, '').trim())
      .find((l) => l && !/^verdict\s*:/i.test(l)) ?? '';
  return line.length <= limit ? line : `${line.slice(0, limit - 1).trimEnd()}…`;
}

/** Applies one event. Pure, so the office can be tested without a browser. */
export function applyEvent(state: OfficeState, event: Stamped): OfficeState {
  const say = (line: FeedLine): FeedLine[] => [...state.feed, line];

  switch (event.type) {
    case 'job-started':
      return { ...initialState, status: 'running', request: event.request };

    case 'step-started':
      return { ...state, busyTeam: event.team, activity: {} };

    case 'speaking':
      return { ...state, activity: { ...state.activity, [memberKey(event.team, event.member)]: { kind: 'working', phase: event.phase } } };

    case 'spoke':
      return {
        ...state,
        activity: { ...state.activity, [memberKey(event.team, event.member)]: { kind: 'idle' } },
        // The checker's reply is shown by the "reviewed" event that follows it.
        feed: event.phase === 'review' ? state.feed : say({ team: event.team, who: event.member, text: DID[event.phase], excerpt: excerptOf(event.text), tone: 'plain' }),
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
        feed: say({ team: event.team, who: 'Needs approval', text: event.approval.what, tone: 'approval' }),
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
        activity: {},
        result: event.reason ? { status: event.status, reason: event.reason } : { status: event.status },
      };

    case 'handed-off':
      return { ...state, handoff: { from: event.from, to: event.to, count: (state.handoff?.count ?? 0) + 1 } };

    case 'assigned':
      return state;
  }
}
