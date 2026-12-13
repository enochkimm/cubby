/**
 * The shape of a company. A company file describes these in one place and the engine reads
 * nothing else about the business.
 */

export interface Member {
  name: string;
  /** Their job on the team, such as "Fact-checker". The lead reads it when splitting work. */
  title: string;
  /** One line on how they write. It goes into their prompt, so it shows in their work. */
  personality: string;
  /** True for a member who writes briefs for generated images. Only matters when the images add-on is on. */
  makesImages?: boolean;
  /**
   * True for a member who may search the web while writing: their own piece of the work, or
   * the draft and its revisions if they lead. Only matters when the model can search.
   */
  searchesWeb?: boolean;
}

/**
 * What a team is for, in the engine's and the office's eyes. A team keeps its kind when a
 * company renames or rewords it, which is how its room keeps the right furniture.
 */
export type TeamKind = 'front-desk' | 'research' | 'strategy' | 'design' | 'writing' | 'development' | 'operations';

/**
 * A team. Its members are listed in order, and the order gives the roles:
 *
 *   the first member  leads: splits the work, writes the draft, revises it
 *   the last member   checks the draft, when the team has more than one member
 *   anyone between    does a piece of the work the lead gives them
 *
 * So a team of one works alone, and a team of two is a writer and a checker.
 */
export interface Team {
  /** Lowercase letters, digits and hyphens. Used in file paths and as a way to name the team in a request. */
  id: string;
  name: string;
  kind?: TeamKind;
  /** Other words a request may use for this team, such as "researchers". */
  aliases?: string[];
  /** A sentence or two on what the team is for and how it works. Every member's prompt includes it. */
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

/** Checked in code: the work must contain one of these phrases, such as a clear "Call: go". */
export interface RequiredPhraseRule {
  kind: 'required-phrase';
  anyOf: string[];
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

export type Rule = BannedWordsRule | RequiredSourcesRule | RequiredPhraseRule | GuidelineRule;

/** Hard limits on spending, in US dollars. A call that could pass either limit is not made. */
export interface Budget {
  perJobUsd: number;
  perMonthUsd: number;
}

/**
 * One stop on the default route: a team id, or several ids for teams that work from the same
 * hand-off and pass their results on together.
 */
export type RouteStop = string | string[];

/** What a company file passes to `defineCompany`. Everything but the name and "about" has a default. */
export interface CompanyInput {
  name: string;
  /** Two or three sentences on what the company does and how it sounds. Every member's prompt starts from it. */
  about: string;
  /** What kind of company it is, in a few words, for a list of several: "A small studio that makes puzzle games". */
  tagline?: string;
  /** Defaults to the seven standard teams (see company/template.ts). */
  teams?: Team[];
  /** Added to the rules the standard teams come with. */
  rules?: Rule[];
  /** A shorthand for the commonest rule: words no team may use. */
  bannedWords?: string[];
  /** The order teams work in when a request names none. Defaults to the standard order, less any team that was dropped. */
  route?: RouteStop[];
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
  tagline?: string;
  teams: Team[];
  rules: Rule[];
  route: RouteStop[];
  budget: Budget;
  model: string;
}
