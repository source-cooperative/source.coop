import { ago, formatBytes, formatObservation } from "./format";

describe("formatObservation", () => {
  it("separates thousands in a count", () => {
    expect(formatObservation("object_count", 1280)).toBe("1,280");
  });

  it("gives a size its units", () => {
    expect(formatObservation("total_bytes", 3_400_000_000_000)).toBe("3.4 TB");
    expect(formatObservation("size", 512)).toBe("512 B");
    expect(formatBytes(80_000_000_000)).toBe("80 GB");
  });

  it("joins a bounding box and leaves text alone", () => {
    expect(formatObservation("bbox", [-180, 60, 180, 90])).toBe("-180, 60, 180, 90");
    expect(formatObservation("crs", "EPSG:3413")).toBe("EPSG:3413");
    expect(formatObservation("formats", { parquet: 3 })).toBe('{"parquet":3}');
  });
});

describe("ago", () => {
  const now = Date.parse("2026-11-10T12:00:00Z");
  it("says how long ago in words", () => {
    expect(ago("2026-11-10T01:00:00Z", now)).toBe("today");
    expect(ago("2026-11-09T01:00:00Z", now)).toBe("yesterday");
    expect(ago("2026-11-01T00:00:00Z", now)).toBe("9 days ago");
  });
});
