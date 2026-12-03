import { LOGGER } from "@/lib/logging";
import { timed, withTimings } from "./timing";

describe("timed", () => {
  let warn: jest.SpyInstance;
  beforeEach(() => {
    warn = jest.spyOn(LOGGER, "warn").mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  const slow = <T>(v: T) =>
    new Promise<T>((r) => setTimeout(() => r(v), 260));

  it("passes the result through and stays quiet when fast", async () => {
    await expect(timed("ddb", async () => 42)).resolves.toBe(42);
    expect(warn).not.toHaveBeenCalled();
  });

  it("logs a slow call with its label and metadata", async () => {
    await timed("ory", () => slow("x"), { cache: "miss" });
    expect(warn).toHaveBeenCalledWith(
      "slow call",
      expect.objectContaining({
        metadata: expect.objectContaining({ label: "ory", cache: "miss" }),
      })
    );
  });

  it("rethrows errors and still records the duration", async () => {
    const res = await withTimings(async () => {
      await expect(
        timed("ddb", async () => {
          throw new Error("boom");
        })
      ).rejects.toThrow("boom");
      return new Response("ok");
    });
    expect(res.headers.get("Server-Timing")).toMatch(/^ddb;dur=\d/);
  });
});

describe("withTimings", () => {
  it("sums per label and omits the header when nothing was timed", async () => {
    const res = await withTimings(async () => {
      await timed("ddb", async () => 1);
      await timed("ddb", async () => 2);
      await timed("ory", async () => 3);
      return new Response("ok");
    });
    expect(res.headers.get("Server-Timing")).toMatch(
      /^ddb;dur=[\d.]+, ory;dur=[\d.]+$/
    );
    const none = await withTimings(async () => new Response("ok"));
    expect(none.headers.has("Server-Timing")).toBe(false);
  });
});
