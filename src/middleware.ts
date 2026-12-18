import { createOryMiddleware } from "@ory/nextjs/middleware";
import { NextRequest, NextResponse } from "next/server";
import { CONFIG } from "@/lib/config";
import { LOGGER } from "@/lib/logging";
import { productUrl } from "@/lib/urls";

/**
 * Ignore Chrome DevTools requests by returning 404.
 * https://developer.chrome.com/docs/devtools/automatic-workspaces#how_does_automatic_workspace_connection_work
 * https://stackoverflow.com/a/79630217
 *
 * @param request
 * @returns response or null
 */
const handleChromeDevTools = (request: NextRequest): NextResponse | null => {
  if (
    request.method === "GET" &&
    request.nextUrl.pathname ===
      "/.well-known/appspecific/com.chrome.devtools.json"
  ) {
    return new NextResponse(null, { status: 404 });
  }
  return null;
};

/**
 * Handle requests to legacy repository description paths.
 * @param request
 * @returns response or null
 */
const handleLegacyRedirects = (request: NextRequest): NextResponse | null => {
  if (request.nextUrl.pathname === "/featured") {
    return NextResponse.redirect(new URL("/products?featured=1", request.url));
  }

  if (request.nextUrl.pathname.startsWith("/repositories")) {
    // Handle the specific pattern: /repositories/[owner_id]/[repo_id]/description
    const pathParts = request.nextUrl.pathname.split("/");

    if (
      pathParts.length >= 5 &&
      ["description", "access"].includes(pathParts[4])
    ) {
      // Extract owner_id and repo_id from the path
      // pathParts[0] = "" (empty due to leading slash)
      // pathParts[1] = "repositories"
      // pathParts[2] = owner_id
      // pathParts[3] = repo_id
      // pathParts[4] = "description" or "access"
      const ownerId = pathParts[2];
      const repoId = pathParts[3];
      const newPath = productUrl(ownerId, repoId);
      LOGGER.debug("Redirecting to new path", {
        operation: "handle_legacy_redirects",
        context: __filename,
        metadata: {
          oldPath: request.nextUrl.pathname,
          newPath,
        },
      });
      return NextResponse.redirect(new URL(newPath, request.url));
    }
  }
  return null;
};

// Top-level routes that share the /{segment}/{segment} shape but are not
// account/product pages — the analytics rewrite and the case redirect must
// leave their second segment alone.
const NON_ACCOUNT_SEGMENTS = new Set([
  "admin",
  "edit",
  "email-verified",
  "feed.xml",
  "featured",
  "logout",
  "onboarding",
  "products",
  "repositories",
]);

/**
 * Redirect `/{Account}/{Product}/...` to its lowercase form. Account and
 * product ids are lowercase-only, so a mixed-case URL can only be a typo or a
 * hand-typed handle. Only the id segments change: everything after them is an
 * object path, and object keys are case-sensitive.
 *
 * Exported for tests.
 */
export const handleCaseRedirect = (
  request: NextRequest,
): NextResponse | null => {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  const { pathname } = request.nextUrl;
  const parts = pathname.split("/");
  // parts[0] is "" (leading slash), parts[1] the account, parts[2] the product.
  const idParts = NON_ACCOUNT_SEGMENTS.has(parts[1].toLowerCase()) ? 2 : 3;
  const lowered = parts
    .map((part, i) => (i > 0 && i < idParts ? part.toLowerCase() : part))
    .join("/");
  if (lowered === pathname) return null;
  const url = request.nextUrl.clone();
  url.pathname = lowered;
  return NextResponse.redirect(url, 308);
};

/**
 * Serve the maintainer analytics view on the product root via a query param
 * (`/{account}/{product}?tab=analytics`). Layouts can't read search params,
 * so the view lives at the internal `/-/analytics` route (which also keeps
 * it from shadowing real object paths) and the query-param URL is rewritten
 * to it here. Other params (e.g. `window`) pass through.
 *
 * Exported for tests: the failure mode is a silently dead ANALYTICS tab.
 */
export const handleProductAnalyticsTab = (
  request: NextRequest,
): NextResponse | null => {
  const { pathname, searchParams } = request.nextUrl;
  const match = pathname.match(/^\/([^/]+)\/[^/]+$/);
  if (
    searchParams.get("tab") === "analytics" &&
    match &&
    !NON_ACCOUNT_SEGMENTS.has(match[1])
  ) {
    const url = request.nextUrl.clone();
    url.pathname = `${pathname}/-/analytics`;
    url.searchParams.delete("tab");
    return NextResponse.rewrite(url);
  }
  return null;
};

/**
 * Undoes Next.js's percent-encoding of Ory's session cookie.
 *
 * A server action that calls `redirect()` renders its target with an internal
 * fetch whose cookie header Next rebuilds with `encodeURIComponent`, turning
 * the base64 padding in Ory's session cookie into `%3D`. Ory rejects that
 * cookie, so the page it lands on renders signed out. Ory's cookie values are
 * base64url, which never contains `%`, so decoding them restores the original.
 *
 * Exported for tests; returns the repaired header, or null when nothing changed.
 */
export const restoreOryCookies = (cookie: string | null): string | null => {
  if (!cookie?.includes("%")) return null;
  const restored = cookie.replace(
    /(\bory_\w*session\w*=)([^;]*)/gi,
    (_, name: string, value: string) => name + decodeURIComponent(value),
  );
  return restored === cookie ? null : restored;
};

// Workers returns fetch() responses with immutable headers, and the Ory proxy
// edits them (it drops content-encoding and re-appends Set-Cookie), so on
// Cloudflare it fails with an empty error some of the time. Copying the
// response gives it headers that can be changed.
const originOf = (url: string | undefined) => {
  try {
    return new URL(url ?? "").origin;
  } catch {
    return undefined;
  }
};
// Compare origins: a prefix match would also accept a lookalike host or port.
const oryOrigin = originOf(CONFIG.auth.api.backendUrl);
const nativeFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const response = await nativeFetch(input, init);
  const url =
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.href
        : input.url;
  return oryOrigin && originOf(url) === oryOrigin
    ? new Response(response.body, response)
    : response;
};

const ory = createOryMiddleware({});

// Path prefixes the Ory middleware proxies (self-service flows, UI redirects).
// For everything else it returns a no-op NextResponse.next(). The trailing
// slash keeps an account such as `/uit-cofud` from matching `/ui`.
// See node_modules/@ory/nextjs/dist/middleware (proxyRequest match list).
const ORY_PROXIED_PREFIXES = [
  "/self-service/",
  "/ui/",
  "/.well-known/ory/",
  "/.ory/",
];

export const middleware = async (request: NextRequest) => {
  for (const handler of [handleLegacyRedirects, handleChromeDevTools]) {
    const response = await handler(request);
    if (response) return response;
  }

  // Let Ory handle its own endpoints (it returns proxied responses with
  // redirects / Set-Cookie that we must not discard). This runs before the
  // analytics rewrite so two-segment Ory paths (e.g. /ui/login) can
  // never be diverted by a stray ?tab=analytics.
  if (
    ORY_PROXIED_PREFIXES.some((prefix) =>
      request.nextUrl.pathname.startsWith(prefix),
    )
  ) {
    return ory(request);
  }

  const caseRedirect = handleCaseRedirect(request);
  if (caseRedirect) return caseRedirect;

  const analyticsRewrite = handleProductAnalyticsTab(request);
  if (analyticsRewrite) return analyticsRewrite;

  const cookie = restoreOryCookies(request.headers.get("cookie"));
  if (cookie) {
    const headers = new Headers(request.headers);
    headers.set("cookie", cookie);
    return NextResponse.next({ request: { headers } });
  }

  return NextResponse.next();
};

export const config = {
  // Exclusions are anchored as directories/files — an unanchored prefix
  // (e.g. `api`) would also skip middleware for any account whose id merely
  // starts with it (apiuser, logophile, …), silently disabling rewrites
  // and Ory handling on their pages.
  //
  // `manifest.webmanifest` is a plain public file, so it skips middleware too.
  //
  // `img/` is excluded for the same reason as `favicon/` and `logo/`: public
  // files keep their mixed-case names (`/img/ringsIcon.svg`), and the case
  // redirect would lowercase them into a 404.
  matcher: [
    "/((?!api/|_next/static|_next/image|favicon\\.ico|favicon/|manifest\\.webmanifest|logo/|img/).*)",
  ],
};
