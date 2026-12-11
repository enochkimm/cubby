import { describe, expect, it } from 'vitest';
import type { Rule } from '../src/company/types.ts';
import { findBannedWords } from '../src/rules/banned-words.ts';
import { checkRules, describeRules } from '../src/rules/check.ts';
import { countSources, sameLink } from '../src/rules/required-sources.ts';

describe('banned words', () => {
  it('finds a word whatever its capitalisation', () => {
    expect(findBannedWords('An ADDICTIVE little game.', ['addictive'])).toEqual(['addictive']);
  });

  it('does not flag a word that only contains the banned one', () => {
    expect(findBannedWords('A secure and curious cat.', ['cure'])).toEqual([]);
  });

  it('flags plural and verb endings of the banned word', () => {
    expect(findBannedWords('It cures boredom.', ['cure'])).toEqual(['cure']);
    expect(findBannedWords('Results are guaranteed.', ['guarantee'])).toEqual(['guarantee']);
  });

  it('matches phrases across line breaks and extra spaces', () => {
    expect(findBannedWords('the best game\n  ever made', ['best game ever'])).toEqual(['best game ever']);
  });
});

describe('required sources', () => {
  it('counts distinct links, ignoring trailing punctuation and repeats', () => {
    const text = 'See https://example.org/a. Also (https://example.org/a) and https://example.org/b, twice: https://EXAMPLE.org/b/';
    expect(countSources(text)).toBe(2);
  });

  it('reads one page given as http and as https as one source', () => {
    expect(countSources('First http://example.org/study/index.html and later https://example.org/study/index.html.')).toBe(1);
    expect(sameLink('http://Example.org/study/')).toBe(sameLink('https://example.org/study'));
  });

  it('counts nothing when there are no links', () => {
    expect(countSources('Everyone knows this.')).toBe(0);
  });
});

describe('checking work against the house rules', () => {
  const rules: Rule[] = [
    { kind: 'banned-words', words: ['addictive', 'guaranteed'], why: 'We do not oversell.' },
    { kind: 'required-sources', atLeast: 2, why: 'Claims must be checkable.', teams: ['research'] },
    { kind: 'guideline', text: 'Never promise a date.' },
  ];

  it('passes work that follows every rule', () => {
    expect(checkRules('Calm. https://example.org/a https://example.org/b', 'research', rules)).toEqual([]);
  });

  it('reports each broken rule with its reason', () => {
    const violations = checkRules('Addictive and guaranteed. https://example.org/a', 'research', rules);
    expect(violations.map((v) => v.rule)).toEqual(['banned-words', 'required-sources']);
    expect(violations[0]?.message).toContain('"addictive", "guaranteed"');
    expect(violations[0]?.message).toContain('We do not oversell.');
    expect(violations[1]?.message).toContain('1 source link');
  });

  it('applies a rule only to the teams it names', () => {
    expect(checkRules('No links here.', 'design', rules)).toEqual([]);
    expect(checkRules('No links here.', 'research', rules)).toHaveLength(1);
  });

  it('never fails work on a guideline, which code cannot judge', () => {
    expect(checkRules('Out on 1 May, we promise.', 'design', rules)).toEqual([]);
  });

  it('tells a team every rule that applies to it, guidelines included', () => {
    expect(describeRules('research', rules)).toHaveLength(3);
    expect(describeRules('design', rules)).toHaveLength(2);
    expect(describeRules('design', rules).join(' ')).toContain('Never promise a date.');
  });
});

describe('a required phrase', () => {
  const rules: Rule[] = [{ kind: 'required-phrase', anyOf: ['Call: go', 'Call: maybe', 'Call: no'], why: 'A plan ends with a decision.', teams: ['strategy'] }];

  it('passes work that holds any one of the phrases, whatever its capitalisation', () => {
    expect(checkRules('We looked at it.\n\nCALL: MAYBE, because of the cost.', 'strategy', rules)).toEqual([]);
  });

  it('flags work that holds none of them, and says which were wanted and why', () => {
    const [violation] = checkRules('We could go either way.', 'strategy', rules);
    expect(violation?.rule).toBe('required-phrase');
    expect(violation?.message).toContain('"Call: go" or "Call: maybe" or "Call: no"');
    expect(violation?.message).toContain('A plan ends with a decision.');
  });

  it('applies only to the teams it names, and is described to them', () => {
    expect(checkRules('No call here.', 'research', rules)).toEqual([]);
    expect(describeRules('strategy', rules)[0]).toContain('"Call: go"');
    expect(describeRules('research', rules)).toEqual([]);
  });
});
