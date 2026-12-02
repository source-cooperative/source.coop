import { NextRequest, NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import { UserSession } from "@/types";
import { LOGGER } from "@/lib/logging";
import {
  recordUpstreamTrace,
  reportFailure,
  routeOf,
  tagRequest,
} from "@/lib/tracing";
import { getApiSession } from "./utils";
import { OperationResult } from "@/lib/operations/result";
import {
  InputSource,
  isProblemResponse,
  Problem,
  problem,
  problemResponse,
  toFieldProblems,
} from "./problems";

/**
 * The route adapter: an operation's result as an HTTP response. A failure is
 * an RFC 9457 problem; `input` says whether the operation was given the body
 * or the query string, so its field errors name the fields the right way.
 */
export function toResponse<T>(
  result: OperationResult<T>,
  status: number = StatusCodes.OK,
  input: InputSource = "body"
): Response {
  if (!result.ok) {
    const errors =
      result.fieldErrors && Object.keys(result.fieldErrors).length
        ? toFieldProblems(result.fieldErrors, input)
        : undefined;
    return problemResponse(problem(result.error, result.message, { errors }));
  }
  return NextResponse.json(result.value, { status });
}

/**
 * The challenge every 401 carries (RFC 9110 §11.6.1). A request that sent a
 * bearer token and still got a 401 had that token refused, since
 * `getApiSession` never falls back to the cookie when one is sent; RFC 6750
 * §3.1 says so with `invalid_token`. Any other scheme gets the bare challenge,
 * which names the one we take.
 */
const challenge = (request: NextRequest) =>
  /^bearer /i.test(request.headers.get("Authorization") ?? "")
    ? 'Bearer error="invalid_token"'
    : "Bearer";

/**
 * `body` as it happened at `request`: its `type` and `instance` as absolute
 * URLs on the request's own origin, the platform's request ID when it gives
 * one (Cloudflare's `cf-ray`, which finds the request in its logs), and the
 * authentication challenge when it is a 401.
 */
function problemAt(request: NextRequest, body: Problem, headers?: HeadersInit) {
  const { origin, pathname } = request.nextUrl;
  const request_id = request.headers.get("cf-ray") ?? undefined;
  if (body.status === StatusCodes.UNAUTHORIZED) {
    headers = new Headers(headers);
    headers.set("WWW-Authenticate", challenge(request));
  }
  return problemResponse(
    {
      ...body,
      type: new URL(body.type, origin).href,
      instance: origin + pathname,
      ...(request_id && { request_id }),
    },
    headers
  );
}

/** `response`, as it happened at `request` if it is a problem. */
async function withOccurrence(response: Response, request: NextRequest) {
  if (!isProblemResponse(response)) return response;
  return problemAt(request, (await response.json()) as Problem, response.headers);
}

/**
 * Wraps a route handler so that every problem it answers is placed at the
 * request (`problemAt`), and anything it throws is a logged `internal`
 * problem. `withApiSession` is built on it; a route that authenticates its
 * caller itself wraps its handler in this directly.
 */
export function withProblems<C>(
  handler: (request: NextRequest, context: C) => Promise<Response>
) {
  return async (request: NextRequest, context: C): Promise<Response> => {
    recordUpstreamTrace(request);
    try {
      const response = await withOccurrence(await handler(request, context), request);
      if (response.status >= 500) reportFailure(`HTTP ${response.status}`);
      return response;
    } catch (error) {
      LOGGER.error("Unhandled API error", {
        operation: `${request.method} ${request.nextUrl.pathname}`,
        error,
      });
      reportFailure("Unhandled API error", error);
      return problemAt(request, problem("internal", "Internal server error"));
    }
  };
}

interface ApiContext<P> {
  request: NextRequest;
  session: UserSession | null;
  params: P;
  /** The parsed JSON body, or undefined when the request has none. */
  body: unknown;
}

const READS = new Set(["GET", "HEAD"]);

/**
 * Wraps a route handler with the parts every API route shares: the session,
 * the awaited path params, the parsed JSON body, and `withProblems`.
 *
 * A request that changes something must carry a bearer token. The cookie
 * fallback in `getApiSession` exists for the app's own reads; a browser
 * session that could POST here would be a cross-site request forgery
 * surface, which server actions are protected from by Next's Origin check
 * and route handlers are not.
 *
 * The catalog pipeline's session has no account, which operations written for
 * people assume. A route says `pipeline: true` to let it through; everywhere
 * else it is anonymous.
 */
export function withApiSession<P = Record<string, never>>(
  handler: (ctx: ApiContext<P>) => Promise<Response>,
  { pipeline = false }: { pipeline?: boolean } = {}
) {
  return withProblems(async (request, { params }: { params: Promise<P> }) => {
    let session =
      READS.has(request.method) || request.headers.has("Authorization")
        ? await getApiSession(request)
        : null;
    if (session?.pipeline && !pipeline) session = null;
    const text = READS.has(request.method) ? "" : await request.text();
    let body: unknown;
    try {
      body = text ? JSON.parse(text) : undefined;
    } catch {
      return problemResponse(problem("invalid", "Request body is not valid JSON"));
    }
    const resolved = await params;
    const ids = resolved as Record<string, string | undefined>;
    const { account_id, product_id } = ids;
    tagRequest(`${request.method} ${routeOf(request.nextUrl.pathname, ids)}`, {
      "account.id": account_id,
      "product.id": product_id,
    });
    return handler({ request, session, params: resolved, body });
  });
}
