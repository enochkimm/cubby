import fs from 'node:fs';

/** The keys the local app can save, by the name the page uses and the variable each is kept in. */
export const KEYS = {
  anthropic: 'ANTHROPIC_API_KEY',
  openai: 'OPENAI_API_KEY',
  higgsfield: 'HF_CREDENTIALS',
} as const;

export type KeyName = keyof typeof KEYS;

export function isKeyName(name: unknown): name is KeyName {
  return typeof name === 'string' && name in KEYS;
}

/** Which keys this process has. Says only whether each is there, never what it is. */
export function keysFound(env: Record<string, string | undefined> = process.env): Record<KeyName, boolean> {
  return { anthropic: Boolean(env[KEYS.anthropic]), openai: Boolean(env[KEYS.openai]), higgsfield: Boolean(env[KEYS.higgsfield]) };
}

/**
 * Why a value cannot be saved as a key, in words for the person who typed it, or null when
 * it can. A key is one run of ordinary characters. Anything else would be a mistake in the
 * paste, or an attempt to write a second line into the file the key is kept in.
 */
export function problemWith(name: KeyName, value: string): string | null {
  if (value.length < 20 || value.length > 400) return 'That does not look like a key: it is too short or too long.';
  if (!/^[A-Za-z0-9_\-.:]+$/u.test(value)) return 'A key is letters, digits and a few marks, with no spaces. Check what was pasted.';
  if (name === 'anthropic' && !value.startsWith('sk-ant-')) return 'An Anthropic API key starts with "sk-ant-".';
  // Both makers' keys start "sk-", so the commonest slip is pasting one into the other's box.
  if (name === 'openai' && value.startsWith('sk-ant-')) return 'That is an Anthropic API key. An OpenAI one starts with "sk-" but not "sk-ant-".';
  if (name === 'openai' && !value.startsWith('sk-')) return 'An OpenAI API key starts with "sk-".';
  if (name === 'higgsfield' && !/^[^:]+:[^:]+$/u.test(value)) return 'A Higgsfield key has two parts with a colon between them: key-id:key-secret.';
  return null;
}

/** A file's text with one variable set: its line replaced if there is one, added if not. Other lines are left alone. */
export function withVariable(text: string, variable: string, value: string): string {
  const lines = text.split('\n');
  const at = lines.findIndex((line) => line.startsWith(`${variable}=`));
  if (at >= 0) lines[at] = `${variable}=${value}`;
  else {
    if (lines.at(-1) === '') lines.pop();
    lines.push(`${variable}=${value}`);
  }
  return `${lines.join('\n').replace(/\n+$/u, '')}\n`;
}

/**
 * Saves a key where cubby keeps keys: in `.env`, a file git ignores, readable only by the
 * person whose computer this is. It is also given to this process, so the next run can use
 * it without a restart. The value must have passed `problemWith`.
 *
 * There is no function here that reads a key back out. The page can save one and can ask
 * whether one is there, and that is all.
 */
export function saveKey(file: string, name: KeyName, value: string, env: Record<string, string | undefined> = process.env): void {
  const before = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  fs.writeFileSync(file, withVariable(before, KEYS[name], value), { mode: 0o600 });
  // The mode above only applies to a new file. One that was already there is tightened too.
  fs.chmodSync(file, 0o600);
  env[KEYS[name]] = value;
}
