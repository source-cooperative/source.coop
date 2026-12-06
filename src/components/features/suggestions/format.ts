const UNITS = ["B", "kB", "MB", "GB", "TB", "PB"];

/** A byte count as a person reads it: 3.4 TB, not 3400000000000. */
export function formatBytes(n: number): string {
  let value = n;
  let unit = 0;
  while (Math.abs(value) >= 1000 && unit < UNITS.length - 1) {
    value /= 1000;
    unit++;
  }
  return `${unit === 0 ? value : value.toFixed(value < 10 ? 1 : 0)} ${UNITS[unit]}`;
}

/**
 * An observed value as a person reads it. Counts get separators, a key that
 * names a size gets units, a list of numbers (a bounding box) is joined, and
 * anything else is shown as it was recorded.
 */
export function formatObservation(key: string, value: unknown): string {
  if (typeof value === "number") {
    return /(^|_)(bytes|size)(_|$)/.test(key) ? formatBytes(value) : value.toLocaleString("en-US");
  }
  if (Array.isArray(value) && value.every((v) => typeof v === "number")) return value.join(", ");
  return typeof value === "string" ? value : JSON.stringify(value);
}

/** Whole days between an observation and now. */
export const daysSince = (at: string, now = Date.now()) => Math.floor((now - new Date(at).getTime()) / 86_400_000);

/** How long ago, in words: "today", "2 days ago". */
export function ago(at: string, now = Date.now()): string {
  const d = daysSince(at, now);
  return d <= 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`;
}
