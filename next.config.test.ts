import nextConfig from "./next.config.js";

const noindexRule = {
  source: "/:path*",
  headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
};

const cacheHeaders = [
  {
    key: "Cache-Control",
    value: "public, max-age=86400, stale-while-revalidate=604800",
  },
];

const cacheRules = [
  { source: "/manifest.webmanifest", headers: cacheHeaders },
  { source: "/favicon/:path*", headers: cacheHeaders },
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
    expect(result).toEqual([noindexRule, ...cacheRules]);
  });

  test("prod stage emits only the cache rules", async () => {
    process.env.STAGE = "prod";
    const result = await nextConfig.headers!();
    expect(result).toEqual(cacheRules);
  });

  test("missing STAGE defaults to noindex", async () => {
    delete process.env.STAGE;
    const result = await nextConfig.headers!();
    expect(result).toEqual([noindexRule, ...cacheRules]);
  });
});
