/** @jest-environment node */
import { setCatalogDb } from "@/lib/clients/d1";
import { asD1, migratedSqlite } from "@/lib/clients/__test-helpers__/d1";
import { catalogEntries } from "./observations";

const sqlite = migratedSqlite();
setCatalogDb(asD1(sqlite));
for (const id of ["org/data", "org/empty", ...Array.from({ length: 120 }, (_, i) => `many/p${i}`)]) {
  const [account_id, product_id] = id.split("/");
  sqlite
    .prepare(
      `INSERT INTO products (id, account_id, product_id, title, visibility, created_at, updated_at)
       VALUES (?, ?, ?, 't', 'public', '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z')`
    )
    .run(id, account_id, product_id);
}
const observe = (product: string, key: string, value: unknown, observed_at = "2026-06-11T00:00:00.000Z") =>
  sqlite
    .prepare(
      `INSERT INTO observations (product_id, account_id, key, value, source, coverage, observed_at)
       VALUES (?, ?, ?, ?, 's', 'complete', ?)`
    )
    .run(product, product.split("/")[0], key, JSON.stringify(value), observed_at);

observe("org/data", "object_count", 1);
observe("org/data", "object_count", 4, "2026-06-12T00:00:00.000Z");
observe("org/data", "total_bytes", 2048);
observe("org/data", "ext_histogram", { tif: 1, json: 3 });
observe("org/data", "ext_bytes", { tif: 1536, json: 512 });
observe("org/data", "store_format", "zarr");
observe("org/data", "bbox", [[0, 0, 1, 1]]);
observe("many/p119", "object_count", 7);

test("gives the latest statistic of each kind, and when the objects last changed", async () => {
  expect(await catalogEntries([{ account_id: "org", product_id: "data" }])).toEqual({
    "org/data": {
      account_id: "org",
      product_id: "data",
      object_count: 4,
      total_bytes: 2048,
      exts: { tif: 1, json: 3 },
      ext_bytes: { tif: 1536, json: 512 },
      store_format: "zarr",
      objects_updated_at: "2026-06-12T00:00:00.000Z",
    },
  });
});

test("leaves out a product with no statistics, and finds them past the 90 a query takes", async () => {
  const products = [{ account_id: "org", product_id: "empty" }, ...Array.from({ length: 120 }, (_, i) => ({ account_id: "many", product_id: `p${i}` }))];
  const found = await catalogEntries(products);
  expect(Object.keys(found)).toEqual(["many/p119"]);
  expect(found["many/p119"].object_count).toBe(7);
  expect(await catalogEntries([])).toEqual({});
});
