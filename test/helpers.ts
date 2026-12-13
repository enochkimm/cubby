import { defineCompany } from '../src/company/define.ts';
import type { Company, CompanyInput, Team } from '../src/company/types.ts';
import type { Model, ModelCall } from '../src/model/types.ts';

const research: Team = {
  id: 'research',
  kind: 'research',
  name: 'Research',
  aliases: ['researchers'],
  does: 'Finds things out.',
  members: [
    { name: 'Ada', title: 'Lead', personality: 'Brief.' },
    { name: 'Ben', title: 'Digger', personality: 'Thorough.' },
    { name: 'Cy', title: 'Checker', personality: 'Exact.' },
  ],
};

const design: Team = {
  id: 'design',
  kind: 'design',
  name: 'Design',
  does: 'Makes concepts.',
  members: [
    { name: 'Dee', title: 'Lead', personality: 'Visual.' },
    { name: 'Eli', title: 'Sketcher', personality: 'Quick.', makesImages: true },
    { name: 'Fay', title: 'Checker', personality: 'Precise.' },
  ],
};

export const desk: Team = {
  id: 'front-desk',
  kind: 'front-desk',
  name: 'Front Desk',
  does: 'Routes and grades.',
  members: [{ name: 'Gus', title: 'Coordinator', personality: 'Fair.' }],
};

/**
 * A two-team company with no rules of its own, small enough to read at a glance in a
 * failing test. It has no front desk unless a test adds one, so most tests see the teams
 * alone.
 */
export function tinyCompany(overrides: Partial<CompanyInput> = {}): Company {
  return defineCompany({
    name: 'Tiny Co',
    about: 'A company that exists for tests.',
    teams: [research, design],
    route: ['research', 'design'],
    ...overrides,
  });
}

export interface FakeModel extends Model {
  /** Every call that reached `complete`, in order. */
  calls: ModelCall[];
}

/**
 * A stand-in for a language model. `reply` decides what each speaker says; by default the
 * lead assigns the one teammate, everyone writes a line that passes the standard rules, the
 * checker approves and the coordinator passes the work.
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

/** Two links, so research passes the standard rule that asks for sources. */
export const SOURCES = 'https://example.org/a https://example.org/b';

function defaultReply(call: ModelCall): string {
  const { member, phase } = call.who;
  switch (phase) {
    case 'route':
      return 'TEAMS: all\nWHY: Every team has a part in this.';
    case 'plan':
      return 'Ben: do the digging\nEli: do the sketches';
    case 'part':
      return `${member}'s piece.`;
    case 'draft':
      return `# Draft by ${member}\n\nThe draft. ${SOURCES}`;
    case 'review':
      return 'VERDICT: approve';
    case 'revise':
      return `# Revised by ${member}\n\nThe revision. ${SOURCES}`;
    case 'grade':
      return 'GRADE: pass';
    case 'redo':
      return `# Reworked by ${member}\n\nThe rework. ${SOURCES}`;
    case 'summary':
      return `# Summary by ${member}\n\nAll done.`;
  }
}

/** The order in which members spoke, as "Ada:plan". */
export function spoken(model: FakeModel): string[] {
  return model.calls.map((c) => `${c.who.member}:${c.who.phase}`);
}
