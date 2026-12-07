import fs from 'node:fs';
import path from 'node:path';

/**
 * What a person can be asked to approve:
 *   run    starting a job that will spend money on model calls
 *   spend  something a team wants to buy
 *   send   something a team wants to go to anyone outside the company
 */
export type ApprovalKind = 'run' | 'spend' | 'send';

export interface Approval {
  id: string;
  kind: ApprovalKind;
  job: string;
  /** Team id, for requests that come from a team's work. */
  team?: string;
  what: string;
  usd?: number;
  status: 'pending' | 'approved' | 'rejected';
  askedAt: string;
  decidedAt?: string;
  decidedBy?: string;
}

export type ApprovalRequest = Pick<Approval, 'kind' | 'job' | 'what'> & Partial<Pick<Approval, 'team' | 'usd'>>;

/**
 * The approval gate: a list of things waiting for a person, kept in one JSON file.
 *
 * Teams have no tools that reach outside the system, so the only thing here that can spend
 * money by itself is a model call, and a real job checks `isApproved` before its first one.
 * For "spend" and "send" requests the gate records the decision and stops there: carrying
 * out an approved request is left to a person.
 */
export class ApprovalGate {
  private readonly file: string;
  private readonly now: () => Date;

  constructor(file: string, now: () => Date = () => new Date()) {
    this.file = file;
    this.now = now;
  }

  ask(request: ApprovalRequest): Approval {
    const all = this.list();
    const approval: Approval = {
      id: `A${all.length + 1}`,
      ...request,
      status: 'pending',
      askedAt: this.now().toISOString(),
    };
    this.save([...all, approval]);
    return approval;
  }

  /** A decision is final. Deciding twice is refused so an approval cannot be quietly reversed after work started. */
  decide(id: string, decision: 'approved' | 'rejected', by: string): Approval {
    const all = this.list();
    const approval = all.find((a) => a.id.toLowerCase() === id.toLowerCase());
    if (!approval) throw new Error(`There is no approval with the id ${id}.`);
    if (approval.status !== 'pending') throw new Error(`${approval.id} was already ${approval.status}.`);

    approval.status = decision;
    approval.decidedAt = this.now().toISOString();
    approval.decidedBy = by;
    this.save(all);
    return approval;
  }

  isApproved(id: string): boolean {
    return this.list().some((a) => a.id === id && a.status === 'approved');
  }

  list(): Approval[] {
    if (!fs.existsSync(this.file)) return [];
    return JSON.parse(fs.readFileSync(this.file, 'utf8')) as Approval[];
  }

  private save(all: Approval[]): void {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, `${JSON.stringify(all, null, 2)}\n`);
  }
}
