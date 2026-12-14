import { NextRequest, NextResponse } from "next/server";
import { StatusCodes } from "http-status-codes";
import { UserSession } from "@/types";
import { LOGGER } from "@/lib/logging";
import { getApiSession } from "./utils";
import { CredentialRefused, UpstreamUnavailable } from "./service-credentials";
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
 * one (Vercel's `x-vercel-id`, which finds the request in its logs), and the
 * authentication challenge when it is a 401.
 */
function problemAt(request: NextRequest, body: Problem, headers?: HeadersInit) {
  const { origin, pathname } = request.nextUrl;
  const request_id = request.headers.get("x-vercel-id") ?? undefined;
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
    try {
      return await withOccurrence(await handler(request, context), request);
    } catch (error) {
      LOGGER.error("Unhandled API error", {
        operation: `${request.method} ${request.nextUrl.pathname}`,
        error,
      });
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
 */
export function withApiSession<P = Record<string, never>>(
  handler: (ctx: ApiContext<P>) => Promise<Response>
) {
  return withProblems(async (request, { params }: { params: Promise<P> }) => {
    const sent = request.headers.has("Authorization");
    let session: UserSession | null = null;
    if (READS.has(request.method) || sent) {
      try {
        session = await getApiSession(request);
      } catch (error) {
        if (error instanceof CredentialRefused) {
          return problemResponse(problem("unauthenticated", error.detail));
        }
        if (error instanceof UpstreamUnavailable) {
          return problemResponse(
            problem("unavailable", "The identity provider that issued the token did not answer, so it could not be checked."),
            { "Retry-After": String(error.retryAfter) }
          );
        }
        throw error;
      }
    }
    // Credentials that were sent and refused are a 401 everywhere, reads
    // included: a public read answered as if anonymous would hide the failure.
    if (sent && !session) {
      return problemResponse(problem("unauthenticated", "The credentials were refused."));
    }
    const text = READS.has(request.method) ? "" : await request.text();
    let body: unknown;
    try {
      body = text ? JSON.parse(text) : undefined;
    } catch {
      return problemResponse(problem("invalid", "Request body is not valid JSON"));
    }
    let status = StatusCodes.INTERNAL_SERVER_ERROR as number;
    try {
      const response = await handler({ request, session, params: await params, body });
      status = response.status;
      return response;
    } finally {
      // Each write names the credential that made it: which key, or which
      // workload, acted for the account (ADR-017). A handler that throws may
      // have written already, so it is logged too.
      if (!READS.has(request.method) && session?.credential) {
        LOGGER.info("API write", {
          operation: `${request.method} ${request.nextUrl.pathname}`,
          metadata: {
            account_id: session.account?.account_id,
            credential: session.credential,
            status,
            request_id: request.headers.get("x-vercel-id") ?? undefined,
          },
        });
      }
    }
  });
}
