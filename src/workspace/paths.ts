import path from 'node:path';
import type { Company } from '../company/types.ts';

/**
 * Where one company's output lives. Everything the teams produce is a plain file under here:
 *
 *   work/<team>/<date>-<title>.md   the work itself
 *   jobs/<job>.json                 what was asked, and how each step ended
 *   jobs/<job>.events.jsonl         the job as it happened, one event per line
 *   costs.jsonl                     every model call and what it cost
 *   approvals.json                  what is waiting for a person, and what was decided
 */
export interface Workspace {
  root: string;
  work: string;
  jobs: string;
  costs: string;
  approvals: string;
}

/**
 * Demo runs get a folder of their own, so simulated costs and approvals never mix with real
 * ones. The underscore cannot appear in a company slug, so no company can collide with it.
 */
export function workspaceFor(company: Company, billing: 'real' | 'simulated', base = 'workspace'): Workspace {
  const root = billing === 'simulated' ? path.join(base, '_demo', company.slug) : path.join(base, company.slug);
  return {
    root,
    work: path.join(root, 'work'),
    jobs: path.join(root, 'jobs'),
    costs: path.join(root, 'costs.jsonl'),
    approvals: path.join(root, 'approvals.json'),
  };
}
