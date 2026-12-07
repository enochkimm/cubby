import type { Approval } from '../../../src/approvals/gate.ts';
import type { Stamped } from '../../../src/events.ts';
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
        feed: say({ team: event.team, who: event.member, text: DID[event.phase], tone: 'plain' }),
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
        feed: say({ team: event.team, who: event.member, text: event.verdict === 'approve' ? 'approved the draft' : 'asked for changes', tone: 'plain' }),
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

    case 'cost':
      return { ...state, costUsd: event.totalUsd };

    case 'job-finished':
      return { ...state, status: 'finished', busyTeam: null, activity: {} };

    case 'assigned':
    case 'handed-off':
      return state;
  }
}
