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

const isMap = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isNumbers = (v: unknown): v is number[] => Array.isArray(v) && v.every((n) => typeof n === "number");

/** A STAC provider as one line: its name, then its roles in brackets. */
const provider = ({ name, roles }: Record<string, unknown>) =>
  `${name}${Array.isArray(roles) && roles.length ? ` (${roles.join(", ")})` : ""}`;

/**
 * An observed value as a person reads it. Counts get separators, a key that
 * names a size gets units, a list of numbers (a bounding box) is joined, and a
 * list of them (several boxes) or of named providers is one per line, with
 * line breaks for the reader to keep. Anything else is shown as it was recorded.
 */
export function formatObservation(key: string, value: unknown): string {
  if (typeof value === "number") {
    return /(^|_)(bytes|size)(_|$)/.test(key) ? formatBytes(value) : value.toLocaleString("en-US");
  }
  if (isNumbers(value)) return value.join(", ");
  if (Array.isArray(value) && value.length && value.every(isNumbers)) return value.map((v) => v.join(", ")).join("\n");
  if (Array.isArray(value) && value.length && value.every((v) => isMap(v) && typeof v.name === "string")) {
    return value.map(provider).join("\n");
  }
  return typeof value === "string" ? value : JSON.stringify(value);
}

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
