/**
 * Terminal colour, used sparingly. Colour is off when output is piped or saved to a file, and
 * when NO_COLOR is set (https://no-color.org), so logs stay clean.
 */
const enabled = process.stdout.isTTY === true && !process.env['NO_COLOR'];

const ansi = (code: number) => (text: string) => (enabled ? `\u001b[${code}m${text}\u001b[0m` : text);

export const bold = ansi(1);
export const dim = ansi(2);
export const red = ansi(31);
export const green = ansi(32);
export const yellow = ansi(33);
export const cyan = ansi(36);

/** Cuts a line to fit, on one line, with an ellipsis. */
export function clip(text: string, width: number): string {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length <= width ? line : `${line.slice(0, Math.max(0, width - 1)).trimEnd()}…`;
}

/** Breaks text into lines of at most `width` characters, at spaces. */
export function wrap(text: string, width: number): string[] {
  const lines: string[] = [];
  let current = '';
  for (const word of text.split(/\s+/)) {
    if (current && current.length + 1 + word.length > width) {
      lines.push(current);
      current = word;
    } else {
      current = current ? `${current} ${word}` : word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/** A model cost. Single calls cost fractions of a cent, so small amounts keep four decimals. */
export function usd(amount: number): string {
  return `$${amount > 0 && amount < 1 ? amount.toFixed(4) : amount.toFixed(2)}`;
}

/** A round amount set by a person, such as a cap. */
export function dollars(amount: number): string {
  return `$${amount.toFixed(2)}`;
}
