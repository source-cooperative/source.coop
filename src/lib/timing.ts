import { AsyncLocalStorage } from "node:async_hooks";
import { CONFIG } from "@/lib/config";
import { LOGGER } from "@/lib/logging";

// Per-request totals by coarse label, for the `Server-Timing` header. Only API
// routes open a scope (`withTimings`); elsewhere `timed` just logs slow calls.
const scope = new AsyncLocalStorage<Map<string, number>>();

/**
 * Awaits `fn`, and logs a warning when it took `CONFIG.timing.slowMs` or more.
 * The duration is also added to the current request's `Server-Timing` totals
 * when there is one. The result and any error pass through unchanged.
 *
 * Time only awaited I/O with this. On Cloudflare Workers the clock advances
 * only at I/O boundaries, so a span with no I/O in it reads as zero.
 *
 * `label` is sent to clients in `Server-Timing`: use a coarse name like `ddb`
 * or `ory`, never a table, key, id or error text. `meta` goes to the log only.
 */
export async function timed<T>(
  label: string,
  fn: () => Promise<T>,
  meta?: Record<string, unknown>
): Promise<T> {
  const start = performance.now();
  try {
    return await fn();
  } finally {
    const ms = performance.now() - start;
    const totals = scope.getStore();
    if (totals) totals.set(label, (totals.get(label) ?? 0) + ms);
    // `?.`: unit tests that stub CONFIG with only the keys they need.
    if (ms >= (CONFIG.timing?.slowMs ?? Infinity)) {
      LOGGER.warn("slow call", {
        operation: "slow_call",
        metadata: { label, ms: Math.round(ms), ...meta },
      });
    }
  }
}

/**
 * Runs `handler` with a fresh set of totals and returns its response with a
 * `Server-Timing` header (`ddb;dur=12.3, ory;dur=80.1`) when anything was
 * timed. A response whose headers are immutable goes out without the header.
 */
export async function withTimings(
  handler: () => Promise<Response>
): Promise<Response> {
  const totals = new Map<string, number>();
  const response = await scope.run(totals, handler);
  if (totals.size) {
    const value = [...totals]
      .map(([label, ms]) => `${label};dur=${ms.toFixed(1)}`)
      .join(", ");
    try {
      response.headers.set("Server-Timing", value);
    } catch {
      // immutable headers (e.g. a proxied fetch Response)
    }
  }
  return response;
}
