/**
 * Returns the banned words and phrases that appear in the text, each once, as written in the rule.
 *
 * Matching ignores case and respects word edges, so banning "cure" does not flag "secure" or
 * "curious". It does flag "cures": a plural or verb ending is still the banned word.
 */
export function findBannedWords(text: string, words: string[]): string[] {
  return words.filter((word) => {
    const phrase = word.trim();
    if (!phrase) return false;
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(phrase)}(?:e?s|d|ed|ing)?(?![\\p{L}\\p{N}])`, 'iu');
    return pattern.test(text);
  });
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
}
