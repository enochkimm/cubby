/**
 * The shape of a company. A company file describes these in one place and the engine reads
 * nothing else about the business: no team, member or rule is named anywhere in `src/`.
 */

/** Every team has exactly one lead and one checker, and at least one other member. */
export type MemberRole = 'lead' | 'member' | 'checker';

export interface Member {
  name: string;
  role: MemberRole;
  /** What this person is good at. The lead reads it when splitting work; the member's own prompt includes it. */
  focus: string;
}

export interface Team {
  /** Lowercase letters, digits and hyphens. Used in file paths and as a way to name the team in a request. */
  id: string;
  name: string;
  /** Other words a request may use for this team, such as "researchers". */
  aliases?: string[];
  /** One sentence on what the team is for. */
  does: string;
  members: Member[];
}

/** Checked in code against every piece of work before it is saved or handed on. */
export interface BannedWordsRule {
  kind: 'banned-words';
  words: string[];
  why: string;
  /** Team ids this applies to. Left out, it applies to every team. */
  teams?: string[];
}

/** Checked in code: the work must contain at least this many distinct links. */
export interface RequiredSourcesRule {
  kind: 'required-sources';
  atLeast: number;
  why: string;
  teams?: string[];
}

/**
 * A rule only a reader can judge ("never promise a release date"). It goes into every prompt
 * and to the checker, but nothing in code can verify it, and the docs say so.
 */
export interface GuidelineRule {
  kind: 'guideline';
  text: string;
  teams?: string[];
}

export type Rule = BannedWordsRule | RequiredSourcesRule | GuidelineRule;

/** Hard limits on model spending, in US dollars. A call that could pass either limit is not made. */
export interface Budget {
  perJobUsd: number;
  perMonthUsd: number;
}

/** What a company file passes to `defineCompany`. */
export interface CompanyInput {
  name: string;
  /** Two or three sentences on what the company does. Every team member's prompt starts from it. */
  about: string;
  teams: Team[];
  rules?: Rule[];
  budget?: Partial<Budget>;
  /** Model id used for real runs. */
  model?: string;
}

/** A validated company with defaults filled in. */
export interface Company {
  name: string;
  /** Derived from the name; names this company's folder in the workspace. */
  slug: string;
  about: string;
  teams: Team[];
  rules: Rule[];
  budget: Budget;
  model: string;
}
