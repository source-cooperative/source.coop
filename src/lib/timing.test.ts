import { LOGGER } from "@/lib/logging";
import { timed } from "./timing";

describe("timed", () => {
  let warn: jest.SpyInstance;
  beforeEach(() => {
    warn = jest.spyOn(LOGGER, "warn").mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  const slow = () => new Promise<void>((r) => setTimeout(r, 260));

  it("passes the result through and stays quiet when fast", async () => {
    await expect(timed("ddb", async () => 42)).resolves.toBe(42);
    expect(warn).not.toHaveBeenCalled();
  });

  it("logs a slow call with its label and metadata", async () => {
    await timed("ory", slow, () => ({ cache: "miss" }));
    expect(warn).toHaveBeenCalledWith(
      "slow call",
      expect.objectContaining({
        metadata: expect.objectContaining({ label: "ory", cache: "miss" }),
      })
    );
  });

  it("rethrows errors, and still logs when slow", async () => {
    await expect(
      timed("ddb", async () => {
        await slow();
        throw new Error("boom");
      })
    ).rejects.toThrow("boom");
    expect(warn).toHaveBeenCalledTimes(1);
  });
});
