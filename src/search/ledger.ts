import { sameLink } from '../rules/required-sources.ts';

/** A page a search returned. */
export interface Source {
  url: string;
  title: string;
}

/** One search a model made while answering, and what came back. */
export interface Search {
  query: string;
  found: Source[];
  /** Why nothing came back, when the search itself failed. A search that finds nothing has not failed. */
  failed?: string;
}

/**
 * How many searches one reply may make, and one job in all. Low on purpose, like the cost
 * caps: a search is paid for each time, and what it returns is read by the model as input,
 * which is paid for too.
 */
export const SEARCHES_PER_CALL = 3;
export const SEARCHES_PER_JOB = 8;

/**
 * Keeps one job's searches within its limit, and remembers every page they returned.
 *
 * The second part is what lets a source be checked in code. A link in a team's work is only
 * as good as the page behind it, and a model can write a link to a page that does not exist.
 * A link the ledger knows was returned by a real search during this job.
 */
export class SearchLedger {
  private used = 0;
  private readonly pages = new Map<string, Source>();
  private readonly perJob: number;

  constructor(perJob: number = SEARCHES_PER_JOB) {
    this.perJob = perJob;
  }

  /** How many searches the next reply may make. Nought once the job's limit is used up. */
  allow(): number {
    return Math.max(0, Math.min(SEARCHES_PER_CALL, this.perJob - this.used));
  }

  /** Counts the searches a reply was charged for and keeps the pages they returned. */
  record(searches: Search[], charged: number): void {
    this.used += charged;
    for (const search of searches) {
      for (const source of search.found) this.pages.set(sameLink(source.url), source);
    }
  }

  /** Searches charged for so far in this job. */
  made(): number {
    return this.used;
  }

  /** True when a search in this job returned this page. */
  knows(link: string): boolean {
    return this.pages.has(sameLink(link));
  }

  sources(): Source[] {
    return [...this.pages.values()];
  }
}
