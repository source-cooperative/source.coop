/** @jest-environment node */
// Reads real rows, so that the cursors the list hands out are ones it takes back.
import { productsTable } from "@/lib/clients/database/products";
import { useTestCatalog } from "@/lib/clients/__test-helpers__/d1";
import { listProductEvents } from "./product-events";

jest.mock("@/lib/logging", () => ({ LOGGER: { error: jest.fn(), info: jest.fn() } }));
jest.mock("@/lib/clients/database/accounts", () => ({
  accountsTable: {
    fetchById: jest.fn(async (id: string) => ({ account_id: id, type: "individual", name: id, disabled: false })),
    fetchManyByIds: jest.fn(async () => []),
  },
}));

const OWNER = { identity_id: "i", account: { account_id: "alice", flags: [] } } as never;
const STRANGER = { identity_id: "j", account: { account_id: "mallory", flags: [] } } as never;

const base = {
  account_id: "alice",
  product_id: "p",
  title: "One",
  description: "",
  created_at: "t",
  updated_at: "t",
  visibility: "public" as const,
  disabled: false,
  featured: 0,
  metadata: { mirrors: {}, primary_mirror: "" },
};

beforeEach(async () => {
  useTestCatalog();
  await productsTable.create(base, { actor: "alice", source: "user" });
  await productsTable.update({ ...base, title: "Two" }, undefined, { actor: "alice", source: "user" });
  await productsTable.update({ ...base, title: "Three" }, undefined, { actor: "alice", source: "user" });
});

test("pages through a product's history, newest first, to the end", async () => {
  const seen: string[] = [];
  let cursor: string | null = null;
  do {
    const result = await listProductEvents(OWNER, "alice", "p", { limit: "2", ...(cursor && { cursor }) });
    if (!result.ok) throw new Error(JSON.stringify(result));
    seen.push(...result.value.items.filter((e) => e.attribute === "title").map((e) => String(e.new_value)));
    cursor = result.value.next_cursor;
  } while (cursor);
  expect(seen).toEqual(["Three", "Two", "One"]);
});

test("shows the history only to people who may edit the product", async () => {
  expect(await listProductEvents(STRANGER, "alice", "p", {})).toMatchObject({ ok: false, error: "forbidden" });
  expect(await listProductEvents(null, "alice", "p", {})).toMatchObject({ ok: false, error: "unauthenticated" });
});

test("refuses a cursor it did not hand out", async () => {
  expect(await listProductEvents(OWNER, "alice", "p", { cursor: "nonsense" })).toMatchObject({
    ok: false,
    error: "invalid",
  });
});
