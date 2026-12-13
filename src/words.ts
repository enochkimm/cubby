/** Names as a phrase: "Design", "Design and Writing", "Research, Design and Writing". */
export function listOf(names: string[]): string {
  return names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/**
 * A length of time as a person would say it when it is a guess: "under a minute", "about a
 * minute", "about 6 minutes". Nothing finer, because the guess is not that good.
 */
export function aboutMinutes(seconds: number): string {
  if (seconds < 45) return 'under a minute';
  const minutes = Math.round(seconds / 60);
  return minutes <= 1 ? 'about a minute' : `about ${minutes} minutes`;
}

/** A length of time that was measured: "42 seconds", "1 minute", "6 minutes 42 seconds". */
export function minutesAndSeconds(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
  if (minutes === 0) return count(rest, 'second');
  return rest === 0 ? count(minutes, 'minute') : `${count(minutes, 'minute')} ${count(rest, 'second')}`;
}

/** Time on a running clock: 0:07, 2:14, 12:03. */
export function clock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/** A measured time in the fewest words, for a tight space: "59 sec", "1 min 8 sec". */
export function shortTime(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  return [minutes ? `${minutes} min` : '', rest || !minutes ? `${rest} sec` : ''].filter(Boolean).join(' ');
}

/** A rough time in the fewest words, for a list: "under 1 min", "7 min". */
export function shortAbout(seconds: number): string {
  return seconds < 45 ? 'under 1 min' : `${Math.max(1, Math.round(seconds / 60))} min`;
}
