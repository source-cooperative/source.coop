import nextConfig from "./next.config.js";

describe("next.config headers()", () => {
  const originalStage = process.env.STAGE;

  afterEach(() => {
    if (originalStage === undefined) {
      delete process.env.STAGE;
    } else {
      process.env.STAGE = originalStage;
    }
  });

  test("non-prod stage emits noindex header on all paths", async () => {
    process.env.STAGE = "dev";
    const result = await nextConfig.headers!();
    expect(result).toEqual([
      {
        source: "/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      { source: "/manifest.webmanifest", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
      { source: "/favicon/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
    ]);
  });

  test("prod stage emits only the cache rules", async () => {
    process.env.STAGE = "prod";
    const result = await nextConfig.headers!();
    expect(result).toEqual([
      { source: "/manifest.webmanifest", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
      { source: "/favicon/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
    ]);
  });

  test("cache sources match the manifest and favicon assets only", async () => {
    const { match } = await import("next/dist/compiled/path-to-regexp");
    const result = await nextConfig.headers!();
    const matches = (path: string) =>
      result
        .filter((r) => r.source !== "/:path*")
        .some((r) => match(r.source)(path) !== false);
    expect(matches("/manifest.webmanifest")).toBe(true);
    expect(matches("/favicon/light/icon.svg")).toBe(true);
    expect(matches("/favicon/icon-192.png")).toBe(true);
    expect(matches("/acme/product")).toBe(false);
  });

  test("missing STAGE defaults to noindex", async () => {
    delete process.env.STAGE;
    const result = await nextConfig.headers!();
    expect(result).toEqual([
      {
        source: "/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      { source: "/manifest.webmanifest", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
      { source: "/favicon/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
    ]);
  });
});
