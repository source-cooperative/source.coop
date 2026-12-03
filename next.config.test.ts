import nextConfig from "./next.config.js";

const sources = (rules: { source: string }[]) => rules.map((r) => r.source);
const cacheSources = ["/manifest.webmanifest", "/favicon/:path*"];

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
  });

  test("prod stage emits only the cache rules", async () => {
    process.env.STAGE = "prod";
    const result = await nextConfig.headers!();
    expect(sources(result)).toEqual(cacheSources);
    expect(JSON.stringify(result)).toContain("max-age=86400");
  });

  test("missing STAGE defaults to noindex", async () => {
    delete process.env.STAGE;
    const result = await nextConfig.headers!();
    expect(sources(result)).toEqual(["/:path*", ...cacheSources]);
  });
});
