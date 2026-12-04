/** @jest-environment node */
import { setCatalogDb } from "@/lib/clients/d1";
import { asD1, migratedSqlite } from "@/lib/clients/__test-helpers__/d1";
import { observationsTable } from "@/lib/clients/database/observations";
import { suggestionsTable } from "@/lib/clients/database/suggestions";
import { importSql, PIPELINE, type CatalogRecord, type ProductState } from "./catalog-import-sql";

jest.mock("@/lib/logging", () => ({ LOGGER: { error: jest.fn(), info: jest.fn() } }));
jest.mock("@/lib/clients/database/accounts", () => ({ accountsTable: {} }));

const NOW = "2026-12-02T00:00:00.000Z";
const product = (id: string, extra: Partial<ProductState> = {}): ProductState => ({
  id,
  title: "Old title",
  description: "Old description",
  doi: null,
  version: 1,
  disabled: false,
  keywords: [],
  ...extra,
});

const drafted = (extra: CatalogRecord = {}): CatalogRecord => ({
  account_id: "org",
  product_id: "data",
  _state: "drafted",
  title: "  New title ",
  description: "New description",
  keywords: ["Ocean", "sea ice", "Not Listed"],
  object_count: 4,
  total_bytes: 2048,
  exts: { tif: 1, json: 3 },
  ext_bytes: { tif: 1536, json: 512 },
  objects_updated_at: "2026-06-11T05:56:50+00:00",
  cataloged_at: "2026-06-26T21:39:58+00:00",
  extent: { spatial: { bbox: [[-10, -5, 10, 5]] }, temporal: { interval: [["2020-01-01T00:00:00Z", null]] } },
  assets: { "2026": { "table:columns": [{ name: "geometry", type: "GEOMETRY" }] }, readme: {} },
  _review: ["description: AI guess, verify with the publisher"],
  ...extra,
});

function load(products: ProductState[]) {
  const sqlite = migratedSqlite();
  setCatalogDb(asD1(sqlite));
  for (const p of products) {
    const [account_id, product_id] = p.id.split("/");
    sqlite
      .prepare(
        `INSERT INTO products (id, account_id, product_id, title, description, visibility, created_at, updated_at, version)
         VALUES (?, ?, ?, ?, ?, 'public', ?, ?, ?)`
      )
      .run(p.id, account_id, product_id, p.title, p.description, NOW, NOW, p.version);
  }
  return sqlite;
}

const usableTags = new Set(["ocean", "sea-ice"]);

test("records statistics and STAC fields as observations a reader finds as the latest", async () => {
  const sqlite = load([product("org/data")]);
  sqlite.exec(importSql({ entries: [drafted()], products: [product("org/data")], usableTags }, { now: NOW }).sql);

  const { items } = await observationsTable.list("org/data", { limit: 50 });
  const byKey = Object.fromEntries(items.map((o) => [o.key, o]));
  expect(Object.keys(byKey).sort()).toEqual(
    ["bbox", "ext_bytes", "ext_histogram", "object_count", "table_columns", "temporal_extent", "total_bytes"]
  );
  expect(byKey.object_count).toMatchObject({
    value: 4,
    source: "s3-inventory",
    coverage: "complete",
    observed_at: "2026-06-11T05:56:50.000Z",
    created_by: PIPELINE,
  });
  expect(byKey.bbox).toMatchObject({ value: [[-10, -5, 10, 5]], source: "metadata-catalog", coverage: "estimate" });
  expect(byKey.table_columns.value).toEqual({ "2026": [{ name: "geometry", type: "GEOMETRY" }] });
});

test("suggests each difference once, trimmed, with the catalog's own caveat as the reason", async () => {
  const p = product("org/data");
  const sqlite = load([p]);
  const { sql, report } = importSql({ entries: [drafted()], products: [p], usableTags }, { now: NOW });
  sqlite.exec(sql);

  const { items } = await suggestionsTable.list("org/data", { limit: 50 });
  expect(items.map((s) => [s.attribute, s.op, s.value]).sort()).toEqual([
    ["description", "replace", "New description"],
    ["keywords", "append", "ocean"],
    ["keywords", "append", "sea-ice"],
    ["title", "replace", "New title"],
  ]);
  expect(items.every((s) => s.status === "pending" && s.created_by === PIPELINE)).toBe(true);
  expect(items.find((s) => s.attribute === "description")!.reasoning).toContain("AI guess, verify with the publisher");
  expect(report.unlistedTags).toEqual(new Map([["not-listed", 1]]));
});

test("a second run adds nothing, and a decided suggestion is not proposed again", async () => {
  const p = product("org/data");
  const sqlite = load([p]);
  const { sql } = importSql({ entries: [drafted()], products: [p], usableTags }, { now: NOW });
  sqlite.exec(sql);
  const [title] = (await suggestionsTable.list("org/data", { limit: 50 })).items.filter((s) => s.attribute === "title");
  sqlite.prepare("UPDATE suggestions SET status = 'rejected', decided_by = 'root', decided_at = ? WHERE id = ?").run(NOW, title.id);

  sqlite.exec(importSql({ entries: [drafted()], products: [p], usableTags }, { now: "2026-12-03T00:00:00.000Z" }).sql);

  expect((await suggestionsTable.list("org/data", { limit: 50 })).items).toHaveLength(4);
  expect((await observationsTable.list("org/data", { limit: 50 })).items).toHaveLength(7);
  expect((await suggestionsTable.get(title.id))!.status).toBe("rejected");
});

test("proposes nothing a product already has, nothing for a disabled one, and only counts for a seeded one", () => {
  const same = product("org/data", { title: "New title", description: "New description", keywords: ["ocean", "sea-ice"] });
  expect(importSql({ entries: [drafted()], products: [same], usableTags }).report.suggestions).toEqual({});
  expect(
    importSql({ entries: [drafted()], products: [product("org/data", { disabled: true })], usableTags }).report.suggestions
  ).toEqual({});

  const seeded = importSql({ entries: [drafted({ _state: "seed" })], products: [product("org/data")], usableTags });
  expect(seeded.report).toMatchObject({ observations: 4, suggestions: {} });
});

test("proposes a DOI only when it is a valid one, and counts catalog entries with no product", () => {
  const p = product("org/data");
  const good = importSql({ entries: [drafted({ sci_doi: "10.1234/abc" })], products: [p], usableTags });
  expect(good.report.suggestions.doi).toBe(1);
  const bad = importSql({ entries: [drafted({ sci_doi: "not a doi" }), { account_id: "x", product_id: "y" }], products: [p], usableTags });
  expect(bad.report.suggestions.doi).toBeUndefined();
  expect(bad.report.unmatched).toBe(1);
});

test("leaves out a value too large for one statement and says so", () => {
  const p = product("org/data");
  const { report } = importSql({ entries: [drafted({ bbox: null, extent: { spatial: { bbox: [Array.from({ length: 20_000 }, () => 1.23456789)] } } })], products: [p], usableTags });
  expect(report.skipped).toEqual([expect.stringContaining("org/data: bbox")]);
});

test("records providers and license as suggestions, not observations", () => {
  const p = product("org/data");
  const { report } = importSql({ entries: [drafted({ license: "CC-BY-4.0", providers: [{ name: "Someone", roles: ["producer"] }] })], products: [p], usableTags });
  expect(report.suggestions).toMatchObject({ providers: 1, license: 1 });
});

test("quotes apostrophes in titles", async () => {
  const p = product("org/data");
  const sqlite = load([p]);
  sqlite.exec(importSql({ entries: [drafted({ title: "It's a title" })], products: [p], usableTags }, { now: NOW }).sql);
  const { items } = await suggestionsTable.list("org/data", { limit: 50 });
  expect(items.find((s) => s.attribute === "title")!.value).toBe("It's a title");
});
