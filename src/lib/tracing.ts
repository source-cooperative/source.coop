import { getCloudflareContext } from "@opennextjs/cloudflare";

/**
 * The slice of Workers tracing this app uses
 * (https://developers.cloudflare.com/workers/observability/traces/custom-spans/).
 * Declared here because the ambient Workers types may predate it.
 */
interface Span {
  spanContext(): { traceId: string; spanId: string };
  setAttribute(key: string, value: string): void;
}

/**
 * The invocation's active span, or undefined outside a Worker (`next dev`,
 * tests) and when the runtime lacks tracing.
 */
function activeSpan(): Span | undefined {
  try {
    const { ctx } = getCloudflareContext() as {
      ctx: { tracing?: { getActiveSpan(): Span | undefined } };
    };
    return ctx.tracing?.getActiveSpan();
  } catch {
    return undefined;
  }
}

/**
 * A `traceparent` naming this invocation's Workers trace, to send to the data
 * proxy (data.source.coop ADR-016). Cloudflare doesn't propagate trace context
 * to a plain `fetch` itself, and the proxy's own spans can't join ours, so the
 * proxy logs this trace ID and returns it as `x-source-trace-id`, and the same
 * ID finds this request in Workers Observability here. The sampled flag is
 * always off: Workers doesn't say whether it sampled the request, and its docs
 * advise against building a `traceparent` from the flags.
 *
 * Send it to the proxy only. Never to Ory, AWS or any other third party.
 */
export function traceparent(): string | undefined {
  const ids = activeSpan()?.spanContext();
  // All zeros means observability is off for this Worker.
  if (!ids || /^0+$/.test(ids.traceId)) return undefined;
  return `00-${ids.traceId}-${ids.spanId}-00`;
}

/** `traceparent()` as headers, empty when there is none. */
export const traceHeaders = (): Record<string, string> => {
  const value = traceparent();
  return value ? { traceparent: value } : {};
};

const TRACEPARENT = /^[\da-f]{2}-([\da-f]{32})-[\da-f]{16}-[\da-f]{2}$/;

/**
 * Records the trace ID a caller sent as `upstream.trace_id` on this
 * invocation's span, so a proxy log line's `trace_id` finds the API calls it
 * caused here. Workers doesn't join an incoming trace, so this attribute is
 * the only link. The header is untrusted: it is stored as an attribute, a
 * well-formed ID or nothing, and decides nothing.
 */
export function recordUpstreamTrace(request: Request): void {
  const id = TRACEPARENT.exec(request.headers.get("traceparent") ?? "")?.[1];
  if (id && !/^0+$/.test(id)) activeSpan()?.setAttribute("upstream.trace_id", id);
}
