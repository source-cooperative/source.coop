/** @jest-environment node */
import type { Product } from "@/types";
import { setCatalogDb } from "@/lib/clients/d1";
import { asD1, migratedSqlite } from "@/lib/clients/__test-helpers__/d1";
import { productsTable } from "@/lib/clients/database/products";
import { tagsTable, type Tag } from "@/lib/clients/database/tags";
import { catalogSql } from "./catalog-sql";

jest.mock("@/lib/logging", () => ({ LOGGER: { error: jest.fn(), info: jest.fn() } }));
jest.mock("@/lib/clients/database/accounts", () => ({ accountsTable: {} }));

const product = (product_id: string, tags: string[], extra: Partial<Product> = {}): Product =>
  ({
    account_id: "o'brien",
    product_id,
    title: "It's a title",
    description: "d",
    created_at: "2020-01-01T00:00:00Z",
    updated_at: "2020-01-02T00:00:00Z",
    visibility: "public",
    disabled: false,
    featured: 3,
    metadata: {
      mirrors: { m: { connection_id: "c", prefix: "o'brien/x/", is_primary: true } },
      primary_mirror: "m",
      tags,
      doi: "10.1234/x",
    },
    ...extra,
  }) as Product;

const tags: Tag[] = [
  { tag_id: "ocean", category: "domain" },
  { tag_id: "sst", pending: true, suggested_by: "alice", suggested_at: "2026-10-26T00:00:00.000Z" },
  {
    tag_id: "seas",
    outcome: "merged",
    reviewed_by: "root",
    reviewed_at: "2026-10-27T00:00:00.000Z",
    merged_into: ["ocean"],
    changed: [{ account_id: "o'brien", product_id: "p1", added: ["ocean"] }],
    previous: {},
  },
];

test("loads products and tags so the app reads back what was written, quotes and all", async () => {
  const sqlite = migratedSqlite();
  setCatalogDb(asD1(sqlite));
  const products = [product("p1", ["ocean", "sst"]), product("p2", [], { visibility: "unlisted" as never })];
  const { sql, missingTags } = catalogSql({ products, tags });
  sqlite.exec(sql);

  expect(missingTags).toEqual([]);
  expect((await productsTable.listByAccount("o'brien")).products).toEqual(
    products.map((p) => (p.metadata.tags?.length ? p : { ...p, metadata: { ...p.metadata, tags: undefined } }))
      .map((p) => JSON.parse(JSON.stringify(p)))
  );
  expect(await tagsTable.listAll()).toEqual([...tags].sort((a, b) => a.tag_id.localeCompare(b.tag_id)));
});

test("adds a tag the list lacks as a suggestion, so an admin sees it", async () => {
  const sqlite = migratedSqlite();
  setCatalogDb(asD1(sqlite));
  const { sql, missingTags } = catalogSql({ products: [product("p1", ["ocean", "stray"])], tags });
  sqlite.exec(sql);
  expect(missingTags).toEqual(["stray"]);
  expect((await tagsTable.listAll()).find((t) => t.tag_id === "stray")).toMatchObject({
    pending: true,
    suggested_by: "import",
  });
});

test.each([
  ["https://doi.org/10.34911/rdnt.8snx6c", "10.34911/rdnt.8snx6c"],
  ["http://dx.doi.org/10.1234/x", "10.1234/x"],
  ["doi: 10.1234/x", "10.1234/x"],
  ["10.1234/x", "10.1234/x"],
])("stores the DOI %s bare", async (stored, bare) => {
  const sqlite = migratedSqlite();
  setCatalogDb(asD1(sqlite));
  const p = product("p1", []);
  sqlite.exec(catalogSql({ products: [{ ...p, metadata: { ...p.metadata, doi: stored } }], tags }).sql);
  expect((await productsTable.listByAccount("o'brien")).products[0].metadata.doi).toBe(bare);
});

test("with reset, replaces what the catalog held", async () => {
  const sqlite = migratedSqlite();
  setCatalogDb(asD1(sqlite));
  sqlite.exec(catalogSql({ products: [product("old", ["ocean"])], tags }).sql);
  sqlite.exec(catalogSql({ products: [product("new", ["ocean"])], tags }, { reset: true }).sql);
  expect((await productsTable.listByAccount("o'brien")).products.map((p) => p.product_id)).toEqual(["new"]);
});
