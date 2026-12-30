import { LOGGER } from "@/lib/logging";

const SLOW_MS = 250;

/**
 * Awaits `fn`, and logs a `slow_call` warning when it took `SLOW_MS` or more.
 * The result and any error pass through unchanged. `meta` is called only when
 * logging, and its fields go in the log line.
 *
 * Time only awaited I/O with this. On Cloudflare Workers the clock advances
 * only at I/O boundaries, so a span with no I/O in it reads as zero.
 */
export async function timed<T>(
  label: string,
  fn: () => Promise<T>,
  meta?: () => Record<string, unknown>
): Promise<T> {
  const start = performance.now();
  try {
    return await fn();
  } finally {
    const ms = performance.now() - start;
    if (ms >= SLOW_MS) {
      LOGGER.warn("slow call", {
        operation: "slow_call",
        metadata: { label, ms: Math.round(ms), ...meta?.() },
      });
    }
  }
}
