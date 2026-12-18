import { after } from "next/server";
import { LOGGER } from "@/lib/logging";

/**
 * Serve a GET from the Cloudflare data centre's cache, filling it from
 * `respond` on a miss. A Worker's own responses bypass the CDN cache, so
 * `s-maxage` alone caches nothing there; the Cache API stores the response for
 * as long as its Cache-Control allows. Outside workerd (`next dev`, Jest) there
 * is no `caches.default` and every request runs `respond`. The Cache API also
 * does nothing on `*.workers.dev` hostnames.
 */
export async function edgeCached(
  request: Request,
  respond: () => Promise<Response>,
): Promise<Response> {
  const cache = (globalThis as { caches?: { default?: Cache } }).caches
    ?.default;
  const hit = await cache?.match(request);
  if (hit) return hit;

  const response = await respond();
  if (cache && response.status < 500) {
    const copy = response.clone();
    after(() =>
      cache.put(request, copy).catch((error: unknown) =>
        LOGGER.warn("Edge cache put failed", {
          operation: "edgeCached",
          metadata: { url: request.url, error },
        }),
      ),
    );
  }
  return response;
}
