"use client";

import { useSyncExternalStore } from "react";
import { exactDate, formatDate, formatRelativeTime } from "@/lib/format";

const subscribe = () => () => {};

/**
 * A timestamp as the viewer's local date ("text"), with how long ago and the raw
 * UTC instant ("3 days ago, 2026-12-04 21:08:24 UTC") for a hover ("hover"). The server
 * has neither the viewer's time zone nor locale, so it renders the UTC form and
 * the browser swaps in the local one right after hydrating, without a hydration
 * mismatch.
 */
export function useWhen(iso: string) {
  const inBrowser = useSyncExternalStore(subscribe, () => true, () => false);
  if (!inBrowser) return { text: formatDate(iso), hover: exactDate(iso) };
  return {
    text: formatDate(iso, true),
    hover: [formatRelativeTime(iso), exactDate(iso)].filter(Boolean).join(", "),
  };
}
