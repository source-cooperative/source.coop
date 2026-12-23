import nextConfig from "./next.config.js";

const sources = (rules: { source: string }[]) => rules.map((r) => r.source);
const cacheSources = [
  "/manifest.webmanifest",
  "/favicon.ico",
  "/favicon/:path*",
  "/-/explainer/:path*",
  "/-/explainer/assets/:path*",
  "/-/explainer/media/:path*",
];

describe("next.config headers()", () => {
  const originalStage = process.env.STAGE;

  afterEach(() => {
    if (originalStage === undefined) {
      delete process.env.STAGE;
    } else {
      process.env.STAGE = originalStage;
    }
  });

  test("non-prod stage emits noindex on all paths, then the cache rules", async () => {
    process.env.STAGE = "dev";
    const result = await nextConfig.headers!();
    expect(sources(result)).toEqual(["/:path*", ...cacheSources]);
    expect(result[0].headers).toEqual([
      { key: "X-Robots-Tag", value: "noindex, nofollow" },
    ]);
  });

  test("prod stage emits only the cache rules", async () => {
    process.env.STAGE = "prod";
    const result = await nextConfig.headers!();
    expect(sources(result)).toEqual(cacheSources);
    for (const rule of result) {
      expect(rule.headers).toEqual([
        {
          key: "Cache-Control",
          value:
            rule.source === "/-/explainer/:path*"
              ? "public, max-age=300"
              : "public, max-age=86400, stale-while-revalidate=604800",
        },
      ]);
    }
  });

  test("missing STAGE defaults to noindex", async () => {
    delete process.env.STAGE;
    const result = await nextConfig.headers!();
    expect(sources(result)).toEqual(["/:path*", ...cacheSources]);
  });
});
