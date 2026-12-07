import { parseArgs } from 'node:util';

export const DEFAULT_COMPANY = 'examples/game-studio/company.ts';

export interface Options {
  /** Path to the company file. */
  company: string;
  demo: boolean;
  yes: boolean;
  fast: boolean;
  /** Everything that is not an option: the request, or a sub-command and its argument. */
  words: string[];
}

/** Reads the options the commands share. */
export function readOptions(args: string[]): Options {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      company: { type: 'string', default: DEFAULT_COMPANY },
      demo: { type: 'boolean', default: false },
      yes: { type: 'boolean', default: false },
      fast: { type: 'boolean', default: false },
    },
  });
  return { company: values.company, demo: values.demo, yes: values.yes, fast: values.fast, words: positionals };
}
