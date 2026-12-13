import { standardRoute, standardRules, standardTeams } from './template.ts';
import type { Budget, Company, CompanyInput, Rule } from './types.ts';
import { findProblems } from './validate.ts';

/**
 * Low on purpose. A first real run should cost cents, and raising a limit is a visible,
 * deliberate edit to the company file.
 */
export const DEFAULT_BUDGET: Budget = { perJobUsd: 0.25, perMonthUsd: 5 };

/** The cheapest current model. Prices are in src/cost/prices.ts. */
export const DEFAULT_MODEL = 'claude-haiku-5-5';

export class CompanyError extends Error {
  readonly problems: string[];

  constructor(problems: string[]) {
    super(`This company file has ${problems.length === 1 ? 'a problem' : 'problems'}:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    this.name = 'CompanyError';
    this.problems = problems;
  }
}

/**
 * Checks a company description and fills in defaults. A company file's default export is the
 * return value of this function, which is what gives the file autocomplete and type errors.
 */
export function defineCompany(input: CompanyInput): Company {
  const teams = input.teams ?? standardTeams();
  const banned: Rule[] = input.bannedWords?.length
    ? [{ kind: 'banned-words', words: input.bannedWords, why: `${input.name?.trim() || 'The company'} does not use these words.` }]
    : [];
  // The standard rules come first, then the company's own.
  const rules = [...standardRules(teams), ...banned, ...(input.rules ?? [])];
  const route = input.route ?? standardRoute(teams);

  const problems = findProblems(input, teams, rules, route);
  if (problems.length > 0) throw new CompanyError(problems);

  return {
    name: input.name.trim(),
    slug: slugify(input.name),
    about: input.about.trim(),
    ...(input.tagline?.trim() ? { tagline: input.tagline.trim() } : {}),
    teams,
    rules,
    route,
    budget: { ...DEFAULT_BUDGET, ...input.budget },
    model: input.model ?? DEFAULT_MODEL,
  };
}

/** Lowercase words joined by hyphens, safe to use as a folder or file name. */
export function slugify(text: string, maxLength = 60): string {
  const slug = text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug.slice(0, maxLength).replace(/-+$/, '') || 'untitled';
}
