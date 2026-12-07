import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { defineCompany } from '../src/company/define.ts';
import type { Company, CompanyInput } from '../src/company/types.ts';
import type { Model, ModelCall } from '../src/model/types.ts';
import { workspaceFor } from '../src/workspace/paths.ts';
import type { Workspace } from '../src/workspace/paths.ts';

/** A two-team company, small enough to read at a glance in a failing test. */
export function tinyCompany(overrides: Partial<CompanyInput> = {}): Company {
  return defineCompany({
    name: 'Tiny Co',
    about: 'A company that exists for tests.',
    teams: [
      {
        id: 'research',
        name: 'Research',
        aliases: ['researchers'],
        does: 'Finds things out.',
        members: [
          { name: 'Ada', role: 'lead', focus: 'Summaries.' },
          { name: 'Ben', role: 'member', focus: 'Digging.' },
          { name: 'Cy', role: 'checker', focus: 'Sources.' },
        ],
      },
      {
        id: 'design',
        name: 'Design',
        does: 'Makes concepts.',
        members: [
          { name: 'Dee', role: 'lead', focus: 'Concepts.' },
          { name: 'Eli', role: 'member', focus: 'Sketches.' },
          { name: 'Fay', role: 'checker', focus: 'Scope.' },
        ],
      },
    ],
    ...overrides,
  });
}

/** A fresh workspace in the system's temporary folder. */
export function tempWorkspace(company: Company, billing: 'real' | 'simulated' = 'simulated'): Workspace {
  return workspaceFor(company, billing, fs.mkdtempSync(path.join(os.tmpdir(), 'cubby-test-')));
}

export interface FakeModel extends Model {
  /** Every call that reached `complete`, in order. */
  calls: ModelCall[];
}

/**
 * A stand-in for a language model. `reply` decides what each speaker says; by default the
 * lead assigns the one teammate, everyone writes a line, and the checker approves.
 */
export function fakeModel(
  reply: (call: ModelCall) => string | undefined = () => undefined,
  options: { billing?: 'real' | 'simulated'; inputTokens?: number; outputTokens?: number } = {},
): FakeModel {
  const calls: ModelCall[] = [];
  const inputTokens = options.inputTokens ?? 100;
  return {
    billing: options.billing ?? 'simulated',
    calls,
    countInputTokens: () => Promise.resolve(inputTokens),
    complete(call) {
      calls.push(call);
      const text = reply(call) ?? defaultReply(call);
      return Promise.resolve({ text, inputTokens, outputTokens: options.outputTokens ?? 50 });
    },
  };
}

function defaultReply(call: ModelCall): string {
  const { member, phase } = call.who;
  switch (phase) {
    case 'plan':
      return 'Ben: do the digging\nEli: do the sketches';
    case 'part':
      return `${member}'s piece.`;
    case 'draft':
      return `# Draft by ${member}\n\nThe draft.`;
    case 'review':
      return 'VERDICT: approve';
    case 'revise':
      return `# Revised by ${member}\n\nThe revision.`;
  }
}

/** The order in which members spoke, as "Ada:plan". */
export function spoken(model: FakeModel): string[] {
  return model.calls.map((c) => `${c.who.member}:${c.who.phase}`);
}
