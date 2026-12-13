/** Names as a phrase: "Design", "Design and Writing", "Research, Design and Writing". */
export function listOf(names: string[]): string {
  return names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}
