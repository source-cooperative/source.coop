/**
 * Format a number of bytes into a human-readable string
 * @param bytes The number of bytes to format
 * @param decimals Maximum decimal places (default 2)
 * @returns A formatted string with appropriate units
 */
export function formatBytes(bytes: number, decimals: number = 2): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(decimals))} ${sizes[i]}`;
}

/** The exact byte count for a hover, e.g. "2,410,123,456 bytes". */
export const exactBytes = (bytes: number) => `${bytes.toLocaleString("en-US")} bytes`;

const COMPACT = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumSignificantDigits: 3,
  maximumFractionDigits: 1,
  roundingPriority: "lessPrecision",
});

/**
 * A count as "8", "18.3K", "346K" or "1.2M": at most one decimal and three
 * digits, so large numbers don't crowd a card. It doesn't round, so a chart
 * axis can show 0.5; `Count` rounds a sampled estimate first. Every count in the UI goes
 * through this; pair it with `exactCount` in a tooltip (see `Count`).
 */
export const formatCount = (count: number) => COMPACT.format(count);

/** The exact count for a hover, e.g. "28,986". */
export const exactCount = (count: number) => count.toLocaleString("en-US");

/** The raw instant for a hover: "2026-03-11 14:02:00 UTC". */
export const exactDate = (iso: string) => {
  const date = new Date(iso);
  // toISOString throws on an unparseable date; an empty tip shows no tooltip.
  return Number.isNaN(date.getTime())
    ? ""
    : date.toISOString().replace("T", " ").replace(/\.\d+Z$/, " UTC");
};

const RELATIVE = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
const DAY_MS = 86_400_000;

/**
 * "3 days ago", "in 5 months", "yesterday": a date relative to now, in whole
 * days, then months, then years. Depends on the clock, so render it only
 * client-side, or accept that server and client may differ.
 */
export function formatRelative(iso: string, now = Date.now()): string {
  const days = Math.round((Date.parse(iso) - now) / DAY_MS);
  if (Math.abs(days) < 30) return RELATIVE.format(days, "day");
  if (Math.abs(days) < 365) return RELATIVE.format(Math.round(days / 30), "month");
  return RELATIVE.format(Math.round(days / 365), "year");
}

/**
 * Format a date as "Mar 11, 2026". Renders in UTC and en-US by default so the
 * server and the browser agree; pass `local` to use the viewer's locale and
 * time zone, which only the browser knows.
 */
export function formatDate(date: string, local = false): string {
  return new Date(date).toLocaleDateString(
    local ? undefined : "en-US",
    local ? { dateStyle: "medium" } : { dateStyle: "medium", timeZone: "UTC" }
  );
}

const RELATIVE_UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['week', 7 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
  ['second', 1],
];

/**
 * Format a date string as a relative time, e.g. "3 weeks ago".
 * @param date The date string to format
 * @param now Reference point, for testing
 * @returns A relative time string, or "" if the date is unparseable
 */
export function formatRelativeTime(date: string, now: Date = new Date()): string {
  const seconds = (new Date(date).getTime() - now.getTime()) / 1000;
  if (Number.isNaN(seconds)) return '';
  const [unit, perUnit] =
    RELATIVE_UNITS.find(([, s]) => Math.abs(seconds) >= s) ??
    RELATIVE_UNITS[RELATIVE_UNITS.length - 1];
  return new Intl.RelativeTimeFormat('en', { numeric: 'auto' }).format(
    Math.round(seconds / perUnit),
    unit
  );
}

const ELLIPSIS = "…";

/**
 * Shorten a URL to something readable in a narrow column: the scheme and a
 * leading "www." go, and the middle is elided so the host and the end of the
 * path both survive. A plain tail-cut ("github.com/source-coop…") would make
 * two links to the same site indistinguishable.
 *
 * The budget is characters, not measured width, so it is a guess at the column.
 * Pair it with CSS truncation as a backstop and the full URL on a title.
 *
 * @param url The URL to shorten, with or without a scheme
 * @param maxLength Maximum characters in the result (default 32)
 * @returns A display string, never longer than maxLength
 */
export function formatUrl(url: string, maxLength: number = 32): string {
  const display = url
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/\/$/, "");

  if (display.length <= maxLength) return display;

  const slash = display.indexOf("/");
  const host = slash === -1 ? display : display.slice(0, slash);
  const path = slash === -1 ? "" : display.slice(slash);

  // A host that busts the budget on its own has no middle worth keeping.
  if (!path || host.length + 2 > maxLength) {
    return display.slice(0, maxLength - 1) + ELLIPSIS;
  }

  const budget = maxLength - host.length - 2; // pay for the host and "/…"

  // ponytail: longest tail starting at a "/", so it reads as whole segments.
  // A width-measuring version would fit better; only worth it if this misfits.
  for (let i = 0; i < path.length; i++) {
    if (path[i] === "/" && path.length - i <= budget) {
      return host + "/" + ELLIPSIS + path.slice(i);
    }
  }

  // One very long segment: cut inside it, dropping leading punctuation.
  const tail = path.slice(path.length - budget).replace(/^[^\p{L}\p{N}]+/u, "");
  return host + "/" + ELLIPSIS + tail;
}
