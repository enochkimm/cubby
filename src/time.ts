/**
 * Dates a person reads (file names, job ids) use the machine's own time zone, so work done
 * in the evening is not filed under tomorrow. Timestamps inside logs stay in UTC.
 */

const two = (n: number) => String(n).padStart(2, '0');

/** The local calendar day, as 2026-03-09. */
export function localDay(date: Date): string {
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** The local date and time in a form that sorts and is safe in a file name, as 20260309-142501. */
export function localStamp(date: Date): string {
  return `${localDay(date).replaceAll('-', '')}-${two(date.getHours())}${two(date.getMinutes())}${two(date.getSeconds())}`;
}
