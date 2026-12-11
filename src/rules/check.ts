import type { Rule } from '../company/types.ts';
import { findBannedWords } from './banned-words.ts';
import { linksIn } from './required-sources.ts';

/** A house rule that a piece of work breaks, in words a person or a model can act on. */
export interface Violation {
  rule: 'banned-words' | 'required-sources' | 'required-phrase';
  message: string;
}

/** The rules that apply to one team. */
export function rulesFor(teamId: string, rules: Rule[]): Rule[] {
  return rules.filter((rule) => !rule.teams || rule.teams.includes(teamId));
}

/** Something that can say whether a link, as `sameLink` gives it, is to a page this job really came by. */
export interface KnownSources {
  knows(link: string): boolean;
}

/**
 * Checks a team's work against the house rules that code can verify. This is where a rule is
 * enforced: the result decides whether work is saved as done and handed on, or blocked,
 * whatever the model was told and whatever the checker said.
 *
 * `searched` is given when the team could search the web. Then a source only counts if a
 * search returned it, and a link to any other page breaks the rule: it may be invented.
 */
export function checkRules(text: string, teamId: string, rules: Rule[], searched?: KnownSources): Violation[] {
  const violations: Violation[] = [];

  for (const rule of rulesFor(teamId, rules)) {
    if (rule.kind === 'banned-words') {
      const found = findBannedWords(text, rule.words);
      if (found.length > 0) {
        violations.push({
          rule: 'banned-words',
          message: `Uses ${found.map((w) => `"${w}"`).join(', ')}, which ${found.length === 1 ? 'is' : 'are'} not allowed. ${rule.why}`,
        });
      }
    } else if (rule.kind === 'required-sources') {
      const links = linksIn(text);
      const unknown = searched ? links.filter((link) => !searched.knows(link)) : [];
      const count = links.length - unknown.length;
      if (unknown.length > 0) {
        violations.push({
          rule: 'required-sources',
          message:
            `Links to ${unknown.length === 1 ? 'a page' : `${unknown.length} pages`} that no search in this job returned (${unknown.slice(0, 3).join(', ')}${unknown.length > 3 ? ', and more' : ''}). ` +
            'A source has to be a page that was found and read, so remove the link or search for it.',
        });
      }
      if (count < rule.atLeast) {
        violations.push({
          rule: 'required-sources',
          message: `Has ${count} source ${count === 1 ? 'link' : 'links'}${searched ? ' from its searches' : ''} and needs at least ${rule.atLeast}. ${rule.why}`,
        });
      }
    } else if (rule.kind === 'required-phrase') {
      const lower = text.toLowerCase();
      if (!rule.anyOf.some((phrase) => lower.includes(phrase.trim().toLowerCase()))) {
        violations.push({ rule: 'required-phrase', message: `Is missing ${rule.anyOf.map((p) => `"${p}"`).join(' or ')}. ${rule.why}` });
      }
    }
  }

  return violations;
}

/** The house rules as lines for a prompt, so the team knows them before code checks them. */
export function describeRules(teamId: string, rules: Rule[]): string[] {
  return rulesFor(teamId, rules).map((rule) => {
    switch (rule.kind) {
      case 'banned-words':
        return `Never use these words or phrases: ${rule.words.join(', ')}. ${rule.why}`;
      case 'required-sources':
        return `Give at least ${rule.atLeast} sources as full web links (https://…). ${rule.why}`;
      case 'required-phrase':
        return `Include one of these, exactly as written: ${rule.anyOf.map((p) => `"${p}"`).join(', ')}. ${rule.why}`;
      case 'guideline':
        return rule.text;
    }
  });
}
