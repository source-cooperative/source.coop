import { getCloudflareContext } from "@opennextjs/cloudflare";

/**
 * The slice of Workers tracing this app uses
 * (https://developers.cloudflare.com/workers/observability/traces/custom-spans/).
 * Declared here because the ambient Workers types may predate it.
 */
interface Span {
  spanContext(): { traceId: string; spanId: string };
  setAttribute(key: string, value: string): void;
  setStatus(status: { code: "ok" | "error" | "unset"; message?: string }): void;
  recordException(error: Error): void;
  updateName(name: string): void;
}

interface Tracing {
  getActiveSpan(): Span | undefined;
  enterSpan<T>(name: string, fn: (span: Span) => T): T;
}

/**
 * Workers tracing, or undefined outside a Worker (`next dev`, tests) and when
 * the runtime lacks it.
 */
function workersTracing(): Tracing | undefined {
  try {
    return (getCloudflareContext() as { ctx: { tracing?: Tracing } }).ctx.tracing;
  } catch {
    return undefined;
  }
}

/** The invocation's active span, if there is one. */
const activeSpan = (): Span | undefined => workersTracing()?.getActiveSpan();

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

type Attributes = Record<string, string | undefined>;

/**
 * Names the invocation after its route and tags it with ids, so traces group
 * by route and can be queried by account or product. Ids only: attributes are
 * stored and exported, so nothing secret goes in one.
 */
export function tagRequest(route: string, attributes: Attributes = {}): void {
  const span = activeSpan();
  if (!span) return;
  span.updateName(route);
  for (const [key, value] of Object.entries(attributes)) {
    if (value) span.setAttribute(key, value);
  }
}

/** A path with each route parameter's value put back as `[name]`. */
export function routeOf(pathname: string, params: Record<string, unknown>): string {
  let route = pathname;
  for (const [name, value] of Object.entries(params)) {
    if (typeof value === "string" && value) {
      route = route.replace(`/${encodeURIComponent(value)}`, `/[${name}]`);
    }
  }
  return route;
}

/**
 * Marks the invocation as failed for Workers Issues, which groups recurring
 * failures. `error` is kept as an exception on the span when there is one.
 */
export function reportFailure(message: string, error?: unknown): void {
  const span = activeSpan();
  if (!span) return;
  if (error instanceof Error) span.recordException(error);
  span.setStatus({ code: "error", message });
}

/**
 * Runs `fn` in a named child span, so a trace shows our own steps beside the
 * automatic fetch and D1 spans. A failure is recorded on the span and
 * rethrown. Outside a Worker it just calls `fn`.
 */
export async function inSpan<T>(
  name: string,
  fn: () => Promise<T>,
  attributes: Attributes = {}
): Promise<T> {
  const tracing = workersTracing();
  if (!tracing) return fn();
  return tracing.enterSpan(name, async (s) => {
    for (const [key, value] of Object.entries(attributes)) {
      if (value) s.setAttribute(key, value);
    }
    try {
      return await fn();
    } catch (error) {
      if (error instanceof Error) s.recordException(error);
      s.setStatus({ code: "error", message: name });
      throw error;
    }
  });
}
