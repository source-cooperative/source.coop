/** @jest-environment node */

jest.mock("server-only", () => ({}));
jest.mock("react", () => ({ cache: (fn: unknown) => fn }));
jest.mock("@duckdb/node-api", () => ({
  DuckDBConnection: { create: jest.fn() },
}));
jest.mock("@/lib/logging", () => ({ LOGGER: { error: jest.fn() } }));
jest.mock("@/lib/urls", () => ({ fileSourceUrl: jest.fn() }));
jest.mock("@/lib/files", () => ({ getExtension: jest.fn() }));
jest.mock("@radix-ui/themes", () => ({ Code: () => null, Text: () => null }));
jest.mock("./PreviewIframe", () => ({}));

// The COG tiling probe calls fetch; make it fail fast so fileTypeLabel tests
// that exercise tif/tiff stay deterministic without real network calls.
global.fetch = jest.fn().mockRejectedValue(new Error("fetch is mocked"));

import { fileTypeLabel, getIframeSrc, parseCogTiling, parseStacType } from "./ObjectPreviewExternal";
import { DuckDBConnection } from "@duckdb/node-api";

const sourceUrl = "https://data.source.coop/account/product/file";

describe("fileTypeLabel", () => {
  describe("Record lookup", () => {
    it.each([
      ["tif", "COG"],
      ["tiff", "COG"],
      ["pmtiles", "PMTiles"],
      ["glb", "binary glTF"],
      ["gltf", "JSON glTF"],
      ["obj", "Wavefront OBJ"],
      ["stl", "STL mesh"],
      ["fgb", "FlatGeobuf"],
      ["geojson", "GeoJSON"],
      ["gpkg", "GeoPackage"],
      ["nc", "NetCDF"],
      ["h5", "HDF5"],
      ["las", "LAS point cloud"],
      ["laz", "LAZ point cloud"],
      ["copc", "Cloud-Optimized Point Cloud"],
      ["bmp", "Bitmap"],
      ["jpg", "JPEG"],
      ["md", "Markdown"],
      ["markdown", "Markdown"],
      ["txt", "Text"],
      ["jsonl", "Newline-delimited JSON"],
      ["ndjson", "Newline-delimited JSON"],
    ])(".%s → %s", async (ext, expected) => {
      await expect(fileTypeLabel(sourceUrl, ext)).resolves.toBe(expected);
    });
  });

  describe("default fallback", () => {
    it.each([
      ["csv", "CSV"],
      ["png", "PNG"],
      ["svg", "SVG"],
      ["gif", "GIF"],
      ["xyz", "XYZ"],
    ])(".%s → %s (toUpperCase)", async (ext, expected) => {
      await expect(fileTypeLabel(sourceUrl, ext)).resolves.toBe(expected);
    });
  });

  describe("parquet", () => {
    function mockDb(rows: unknown[][]) {
      const db = {
        run: jest.fn().mockResolvedValue(undefined),
        runAndReadAll: jest.fn().mockResolvedValue({ getRows: () => rows }),
        closeSync: jest.fn(),
      };
      (DuckDBConnection.create as jest.Mock).mockResolvedValue(db);
      return db;
    }

    beforeEach(() => jest.clearAllMocks());

    it("returns 'STAC GeoParquet' when the schema has stac_version and geometry", async () => {
      mockDb([[true]]);
      await expect(fileTypeLabel(sourceUrl, "parquet")).resolves.toBe(
        "STAC GeoParquet",
      );
    });

    it("returns 'Parquet' when the schema check finds no STAC columns", async () => {
      mockDb([]);
      await expect(fileTypeLabel(sourceUrl, "parquet")).resolves.toBe("Parquet");
    });

    it("returns 'Parquet' when DuckDB throws", async () => {
      (DuckDBConnection.create as jest.Mock).mockRejectedValue(
        new Error("connection failed"),
      );
      await expect(fileTypeLabel(sourceUrl, "parquet")).resolves.toBe("Parquet");
    });
  });

  describe("json", () => {
    beforeEach(() => jest.clearAllMocks());

    function mockStacFetch(body: string) {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        status: 206,
        text: () => Promise.resolve(body),
      });
    }

    it("returns 'STAC Catalog' for a STAC Catalog JSON", async () => {
      mockStacFetch('{"type":"Catalog","stac_version":"1.1.0","id":"test"}');
      await expect(fileTypeLabel(sourceUrl, "json")).resolves.toBe("STAC Catalog");
    });

    it("returns 'STAC Collection' for a STAC Collection JSON", async () => {
      mockStacFetch('{"type":"Collection","stac_version":"1.0.0","id":"test"}');
      await expect(fileTypeLabel(sourceUrl, "json")).resolves.toBe("STAC Collection");
    });

    it("returns 'STAC Item' for a STAC Feature JSON", async () => {
      mockStacFetch('{"type":"Feature","stac_version":"1.0.0","id":"test"}');
      await expect(fileTypeLabel(sourceUrl, "json")).resolves.toBe("STAC Item");
    });

    it("returns 'STAC ItemCollection' for a STAC FeatureCollection JSON", async () => {
      mockStacFetch('{"type":"FeatureCollection","stac_version":"1.0.0","features":[]}');
      await expect(fileTypeLabel(sourceUrl, "json")).resolves.toBe("STAC ItemCollection");
    });

    it("returns 'JSON' for a non-STAC JSON file", async () => {
      (global.fetch as jest.Mock).mockRejectedValueOnce(new Error("network"));
      await expect(fileTypeLabel(sourceUrl, "json")).resolves.toBe("JSON");
    });

    it("returns 'JSON' when the probe returns 200 instead of 206", async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        status: 200,
        body: { cancel: jest.fn().mockResolvedValue(undefined) },
      });
      await expect(fileTypeLabel(sourceUrl, "json")).resolves.toBe("JSON");
    });
  });
});

// Helper: build a mock fetch Response whose arrayBuffer() returns the given bytes.
function mockFetchResponse(bytes: Buffer) {
  (global.fetch as jest.Mock).mockResolvedValueOnce({
    ok: true,
    status: 206,
    arrayBuffer: () => Promise.resolve(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)),
  });
}

describe("getIframeSrc", () => {
  describe("tif/tiff", () => {
    it("returns the image-viewer URL for a regular TIFF (IFD beyond probe)", async () => {
      // Simulate a non-COG TIFF: valid header but IFD offset points past the buffer.
      const buf = Buffer.alloc(64);
      buf.writeUInt16LE(0x4949, 0);
      buf.writeUInt16LE(42, 2);
      buf.writeUInt32LE(0xffff, 4); // IFD beyond probe
      mockFetchResponse(buf);
      await expect(getIframeSrc(sourceUrl, "tif")).resolves.toMatch(/image-viewer/);
    });

    it("returns the image-viewer URL for a regular TIFF with .tiff extension", async () => {
      const buf = Buffer.alloc(64);
      buf.writeUInt16LE(0x4949, 0);
      buf.writeUInt16LE(42, 2);
      buf.writeUInt32LE(0xffff, 4);
      mockFetchResponse(buf);
      await expect(getIframeSrc(sourceUrl, "tiff")).resolves.toMatch(/image-viewer/);
    });

    it("returns the cog-viewer URL when the probe returns null (multi-tile COG)", async () => {
      // Probe fails → null → not "tiff" → show viewer.
      (global.fetch as jest.Mock).mockRejectedValueOnce(new Error("network"));
      await expect(getIframeSrc(sourceUrl, "tiff")).resolves.toMatch(/cog-viewer/);
    });

    it("returns the cog-viewer URL and does not buffer body on a 200 response", async () => {
      // Origin ignored Range header → 200 instead of 206. The probe must not
      // read the body (which could be a multi-GB TIFF) and must return null so
      // the viewer is still offered.
      const cancel = jest.fn().mockResolvedValue(undefined);
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        status: 200,
        body: { cancel },
        arrayBuffer: jest.fn(), // must not be called
      });
      await expect(getIframeSrc(sourceUrl, "tif")).resolves.toMatch(/cog-viewer/);
      expect(cancel).toHaveBeenCalled();
    });
  });

  describe("json", () => {
    beforeEach(() => jest.clearAllMocks());

    it("returns the STAC Browser URL for a STAC Catalog JSON", async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        status: 206,
        text: () => Promise.resolve('{"type":"Catalog","stac_version":"1.1.0"}'),
      });
      await expect(getIframeSrc(sourceUrl, "json")).resolves.toBe(
        "https://browser.moregeo.it/external/data.source.coop/account/product/file",
      );
    });

    it("returns the JSON viewer URL for a non-STAC JSON file", async () => {
      (global.fetch as jest.Mock).mockRejectedValueOnce(new Error("network"));
      await expect(getIframeSrc(sourceUrl, "json")).resolves.toMatch(/json-viewer/);
    });
  });
});

// Build a minimal standard TIFF buffer (little-endian, magic=42) with the
// given IFD entries. Each entry is { tag, value }; type is always LONG.
function buildTiff(entries: { tag: number; value: number }[]): Buffer {
  const headerSize = 8;
  const countSize = 2;
  const entrySize = 12;
  const size = headerSize + countSize + entries.length * entrySize;
  const buf = Buffer.alloc(size);
  buf.writeUInt16LE(0x4949, 0); // II
  buf.writeUInt16LE(42, 2);     // TIFF magic
  buf.writeUInt32LE(8, 4);      // IFD at offset 8
  buf.writeUInt16LE(entries.length, 8);
  for (let i = 0; i < entries.length; i++) {
    const base = 10 + i * entrySize;
    buf.writeUInt16LE(entries[i].tag, base);
    buf.writeUInt16LE(4, base + 2);           // type LONG
    buf.writeUInt32LE(1, base + 4);           // count 1
    buf.writeUInt32LE(entries[i].value, base + 8);
  }
  return buf;
}

describe("parseCogTiling", () => {
  it("returns null for an empty buffer", () => {
    expect(parseCogTiling(Buffer.alloc(0))).toBeNull();
  });

  it("returns null for a non-TIFF buffer", () => {
    expect(parseCogTiling(Buffer.from("not a tiff file"))).toBeNull();
  });

  it("returns null for a BigTIFF buffer shorter than 16 bytes", () => {
    // BigTIFF needs 16 bytes for the header (II/MM + 43 + 2 + 2 + 8-byte offset).
    // A 12-byte buffer would throw a RangeError if not guarded.
    const buf = Buffer.alloc(12);
    buf.writeUInt16LE(0x4949, 0); // II
    buf.writeUInt16LE(43, 2);     // BigTIFF magic
    expect(parseCogTiling(buf)).toBeNull();
  });

  it("returns 'tiff' when the IFD offset points past the buffer (IFD at end of file)", () => {
    // A regular TIFF writes its IFD at the end of the file; only the first 8 KB
    // of the file is probed, so the IFD offset will be beyond buf.length.
    const buf = Buffer.alloc(64);
    buf.writeUInt16LE(0x4949, 0); // II (little-endian)
    buf.writeUInt16LE(42, 2);     // TIFF magic
    buf.writeUInt32LE(0xffff, 4); // IFD offset far beyond the buffer
    expect(parseCogTiling(buf)).toBe("tiff");
  });

  it("returns 'striped' when RowsPerStrip is present and no tile tags", () => {
    const buf = buildTiff([
      { tag: 256, value: 1024 }, // ImageWidth
      { tag: 257, value: 1024 }, // ImageLength
      { tag: 278, value: 256 },  // RowsPerStrip
    ]);
    expect(parseCogTiling(buf)).toBe("striped");
  });

  it("returns null for a normally-tiled COG (multiple tiles)", () => {
    const buf = buildTiff([
      { tag: 256, value: 1024 }, // ImageWidth
      { tag: 257, value: 1024 }, // ImageLength
      { tag: 322, value: 256 },  // TileWidth
      { tag: 323, value: 256 },  // TileLength
    ]);
    expect(parseCogTiling(buf)).toBeNull();
  });

  it("returns 'single-tile' when the tile covers the full image", () => {
    const buf = buildTiff([
      { tag: 256, value: 256 },  // ImageWidth
      { tag: 257, value: 256 },  // ImageLength
      { tag: 322, value: 256 },  // TileWidth == ImageWidth
      { tag: 323, value: 256 },  // TileLength == ImageLength
    ]);
    expect(parseCogTiling(buf)).toBe("single-tile");
  });

  it("returns 'single-tile' when a larger tile covers a smaller image", () => {
    // A 512×512 tile wrapping a 300×300 image is still a single tile.
    const buf = buildTiff([
      { tag: 256, value: 300 },  // ImageWidth
      { tag: 257, value: 300 },  // ImageLength
      { tag: 322, value: 512 },  // TileWidth > ImageWidth
      { tag: 323, value: 512 },  // TileLength > ImageLength
    ]);
    expect(parseCogTiling(buf)).toBe("single-tile");
  });

  it("returns null when tile tags are present but no image dimensions", () => {
    // Can't determine single-tile without dimensions; treat as multi-tile.
    const buf = buildTiff([
      { tag: 322, value: 256 },
      { tag: 323, value: 256 },
    ]);
    expect(parseCogTiling(buf)).toBeNull();
  });

  it("handles SHORT-typed tags (type=3)", () => {
    // Build a buffer where ImageWidth/ImageLength are SHORT (type=3)
    const buf = buildTiff([
      { tag: 256, value: 512 },
      { tag: 257, value: 512 },
      { tag: 322, value: 256 },
      { tag: 323, value: 256 },
    ]);
    // Rewrite the type fields to SHORT for ImageWidth and ImageLength
    // Entry 0 at base=10: type at base+2
    buf.writeUInt16LE(3, 12); // ImageWidth → SHORT
    buf.writeUInt16LE(3, 24); // ImageLength → SHORT
    // SHORT values use read16, so the 2-byte value at the value field:
    // The value 512 = 0x200 was written as LONG (4 bytes), but as SHORT we
    // read only the first 2 bytes, which is still 0x200 in LE. Result is same.
    expect(parseCogTiling(buf)).toBeNull(); // 512×512 image, 256×256 tiles → 4 tiles
  });
});

describe("parseStacType", () => {
  it.each([
    ['{"type":"Catalog","stac_version":"1.1.0"}', "Catalog"],
    ['{"type":"Collection","stac_version":"1.0.0"}', "Collection"],
    ['{"type":"Feature","stac_version":"1.0.0"}', "Feature"],
    ['{"type":"FeatureCollection","stac_version":"1.0.0"}', "FeatureCollection"],
  ])("returns %s type from JSON text", (text, expected) => {
    expect(parseStacType(text)).toBe(expected);
  });

  it("returns null when stac_version is absent", () => {
    expect(parseStacType('{"type":"Catalog"}')).toBeNull();
  });

  it("returns null for an unknown type with stac_version", () => {
    expect(parseStacType('{"type":"Unknown","stac_version":"1.0.0"}')).toBeNull();
  });

  it("returns null for empty string", () => {
    expect(parseStacType("")).toBeNull();
  });

  it("works on a truncated Range response that still contains the key fields", () => {
    const truncated = '{"type" : "Catalog", "stac_version" : "1.0.0", "id": "partial-';
    expect(parseStacType(truncated)).toBe("Catalog");
  });
});
