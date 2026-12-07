import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ApprovalGate } from '../src/approvals/gate.ts';
import { findProposals } from '../src/approvals/proposals.ts';

function tempGate(): ApprovalGate {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cubby-gate-')), 'approvals.json');
  return new ApprovalGate(file, () => new Date('2026-03-15T12:00:00Z'));
}

describe('the approval gate', () => {
  it('holds a request as pending until a person decides', () => {
    const gate = tempGate();
    const asked = gate.ask({ kind: 'spend', job: 'job-1', team: 'design', what: 'Print posters', usd: 40 });

    expect(asked).toMatchObject({ id: 'A1', status: 'pending' });
    expect(gate.isApproved('A1')).toBe(false);

    const decided = gate.decide('A1', 'approved', 'Sam');
    expect(decided).toMatchObject({ status: 'approved', decidedBy: 'Sam', decidedAt: '2026-03-15T12:00:00.000Z' });
    expect(gate.isApproved('A1')).toBe(true);
  });

  it('never counts a rejected request as approved', () => {
    const gate = tempGate();
    gate.ask({ kind: 'send', job: 'job-1', what: 'Email the list' });
    gate.decide('A1', 'rejected', 'Sam');
    expect(gate.isApproved('A1')).toBe(false);
  });

  it('refuses to change a decision once made', () => {
    const gate = tempGate();
    gate.ask({ kind: 'send', job: 'job-1', what: 'Email the list' });
    gate.decide('A1', 'rejected', 'Sam');
    expect(() => gate.decide('A1', 'approved', 'Sam')).toThrow('already rejected');
    expect(gate.isApproved('A1')).toBe(false);
  });

  it('refuses an id it does not know', () => {
    expect(() => tempGate().decide('A9', 'approved', 'Sam')).toThrow('no approval');
  });

  it('keeps its list in a file, so a decision outlives the process that asked', () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cubby-gate-')), 'approvals.json');
    new ApprovalGate(file).ask({ kind: 'send', job: 'job-1', what: 'Email the list' });
    new ApprovalGate(file).decide('a1', 'approved', 'Sam');
    expect(new ApprovalGate(file).list()).toMatchObject([{ id: 'A1', status: 'approved' }]);
  });
});

describe('finding what a team asks for', () => {
  it('reads spend and send requests from list items', () => {
    const work = '# Poster\n\n## Needs approval\n\n- [spend $1,250.50] Print run\n* [SEND] Email the list\n- [spend] A kettle, price unknown';
    expect(findProposals(work)).toEqual([
      { kind: 'spend', what: 'Print run', usd: 1250.5 },
      { kind: 'send', what: 'Email the list' },
      { kind: 'spend', what: 'A kettle, price unknown' },
    ]);
  });

  it('ignores ordinary text that only mentions spending or sending', () => {
    expect(findProposals('We could spend $40 on posters and send them out.\n- [x] done\n- [draft] a note')).toEqual([]);
  });
});
