"use client";

import { useSyncExternalStore } from "react";
import { exactDate, formatDate, formatRelativeTime } from "@/lib/format";

const subscribe = () => () => {};

/**
 * Minutes, not seconds, and the zone name so the time is unambiguous. Spelled
 * out as fields because `timeStyle` has no minutes-with-zone form and cannot
 * be combined with them; Intl still orders and punctuates them per locale.
 */
export const FULL: Intl.DateTimeFormatOptions = {
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZoneName: "short",
};

/**
 * A timestamp as the viewer's local date ("text"), with the full local date and
 * time, how long ago, and the raw UTC instant for a hover ("hover"). The server
 * has neither the viewer's time zone nor locale, so it renders the UTC form and
 * the browser swaps in the local one right after hydrating, without a hydration
 * mismatch.
 */
export function useWhen(iso: string) {
  const inBrowser = useSyncExternalStore(subscribe, () => true, () => false);
  if (!inBrowser) return { text: formatDate(iso), hover: exactDate(iso) };
  const date = new Date(iso);
  return {
    text: formatDate(iso, true),
    hover: `${date.toLocaleString(undefined, FULL)} (${formatRelativeTime(iso)}) · ${exactDate(iso)}`,
  };
}
