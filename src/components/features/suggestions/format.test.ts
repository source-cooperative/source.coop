import { formatBytes, formatObservation, observationChange } from "./format";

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

  it("puts each box and each provider on a line of its own", () => {
    expect(formatObservation("bbox", [[-180, 60, 180, 90], [1, 2, 3, 4]])).toBe("-180, 60, 180, 90\n1, 2, 3, 4");
    expect(
      formatObservation("providers", [
        { name: "Province of BC", roles: ["producer", "licensor"], url: "https://x.test" },
        { name: "Source" },
      ])
    ).toBe("Province of BC (producer, licensor)\nSource");
  });
});

describe("observationChange", () => {
  it("says what a count moved by", () => {
    expect(observationChange("object_count", 118, 124)).toEqual({ from: "118", to: "124", delta: "+6" });
    expect(observationChange("total_bytes", 1_800_000_000, 1_700_000_000)).toEqual({
      from: "1.8 GB",
      to: "1.7 GB",
      delta: "−100 MB",
    });
  });

  it("has no earlier value the first time", () => {
    expect(observationChange("bbox", null, [-1, 2, 3, 4])).toEqual({ from: null, to: "-1, 2, 3, 4", delta: null });
  });

  it("shows only the entries of a map that moved", () => {
    expect(observationChange("ext_histogram", { json: 51, parquet: 12 }, { json: 51, parquet: 14, md: 3 })).toEqual({
      from: "parquet 12",
      to: "parquet 14, md 3",
      delta: null,
    });
  });
});
