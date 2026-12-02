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

const isMap = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * How an observed value moved, in the words a person reads: the value it had
 * (null the first time), the value it has, and for a number the signed
 * difference. A map of counts or sizes (a histogram) shows only the entries
 * that moved, so one changed file type isn't buried in the rest.
 */
export function observationChange(key: string, from: unknown, to: unknown): { from: string | null; to: string; delta: string | null } {
  if (isMap(to) && (from === null || isMap(from))) {
    const was = from ?? {};
    const moved = Object.keys({ ...was, ...to }).filter((k) => JSON.stringify(was[k]) !== JSON.stringify(to[k]));
    const show = (m: Record<string, unknown>) =>
      moved.filter((k) => k in m).map((k) => `${k} ${formatObservation(key, m[k])}`).join(", ") || null;
    return { from: from === null ? null : show(was), to: show(to) ?? "none", delta: null };
  }
  const delta =
    typeof from === "number" && typeof to === "number"
      ? `${to >= from ? "+" : "−"}${formatObservation(key, Math.abs(to - from))}`
      : null;
  return { from: from === null ? null : formatObservation(key, from), to: formatObservation(key, to), delta };
}
