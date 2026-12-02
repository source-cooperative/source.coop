/** @jest-environment node */
// The operation's own tests mock the table, so they can't tell whether the
// cursors the table hands out are ones the operation accepts back. This pages
// through real rows, following next_cursor to the end.
import { productsTable } from "@/lib/clients/database/products";
import { useTestCatalog } from "@/lib/clients/__test-helpers__/d1";
import { listProducts } from "./products";

jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("@/lib/logging", () => ({ LOGGER: { error: jest.fn(), info: jest.fn() } }));
jest.mock("@/lib/clients/database/accounts", () => {
  const account = (account_id: string) => ({
    account_id,
    type: "individual",
    name: account_id,
    disabled: false,
  });
  return {
    accountsTable: {
      fetchById: jest.fn(async (id: string) => account(id)),
      fetchManyByIds: jest.fn(async (ids: string[]) => [...new Set(ids)].map(account)),
    },
  };
});

const product = (account_id: string, product_id: string, featured = 0) => ({
  account_id,
  product_id,
  title: product_id,
  description: "",
  created_at: "t",
  updated_at: "t",
  visibility: "public" as const,
  disabled: false,
  featured,
  metadata: { mirrors: {}, primary_mirror: "" },
});

type Page = { items: { account_id: string; product_id: string }[]; next_cursor: string | null };

/** Every page of a listing, in order, following next_cursor until it is null. */
async function walk(query: Record<string, string>, account?: string) {
  const seen: string[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < 20; i++) {
    const result = await listProducts(null, { ...query, ...(cursor && { cursor }) }, account);
    if (!result.ok) throw new Error(JSON.stringify(result));
    const page = result.value as Page;
    seen.push(...page.items.map((p) => `${p.account_id}/${p.product_id}`));
    cursor = page.next_cursor;
    if (!cursor) return seen;
  }
  throw new Error("never reached the last page");
}

beforeEach(async () => {
  useTestCatalog();
  for (const [a, p, f] of [
    ["alice", "e", 0],
    ["alice", "d", 3],
    ["bob", "c", 3],
    ["alice", "b", 1],
    ["bob", "a", 0],
  ] as const) {
    await productsTable.create(product(a, p, f), { actor: "tester", source: "user" });
  }
});

test("the public listing pages to the end, featured first", async () => {
  expect(await walk({ limit: "2" })).toEqual(["alice/d", "bob/c", "alice/b", "alice/e", "bob/a"]);
});

test("the featured listing pages to the end", async () => {
  expect(await walk({ limit: "1", featured: "true" })).toEqual(["alice/d", "bob/c", "alice/b"]);
});

test("an account's listing pages to the end, by product id", async () => {
  expect(await walk({ limit: "2" }, "alice")).toEqual(["alice/b", "alice/d", "alice/e"]);
});

test("a page that ends exactly at the last product has no next cursor", async () => {
  const result = await listProducts(null, { limit: "5" });
  expect(result.ok && (result.value as Page).next_cursor).toBeNull();
});
