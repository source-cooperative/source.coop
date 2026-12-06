/** @jest-environment node */
// The operations' own tests mock the tables. This one runs them on real SQL,
// so the writes each flow makes are checked against the schema's rules.
import { productsTable } from "@/lib/clients/database/products";
import { tagsTable } from "@/lib/clients/database/tags";
import { batch } from "@/lib/clients/d1";
import { useTestCatalog } from "@/lib/clients/__test-helpers__/d1";
import { deleteTag, updateTag } from "./tags";

jest.mock("@/lib/api/authz", () => ({ isAdmin: jest.fn().mockReturnValue(true) }));
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("@/lib/logging", () => ({ LOGGER: { error: jest.fn(), info: jest.fn() } }));
jest.mock("@/lib/clients/database/accounts", () => ({
  accountsTable: {
    fetchById: jest.fn().mockResolvedValue({ account_id: "a", type: "individual", name: "A", disabled: false }),
  },
}));

const ROOT = { account: { account_id: "root" } } as never;

const product = (product_id: string, tags: string[]) => ({
  account_id: "a",
  product_id,
  title: product_id,
  description: "",
  created_at: "t",
  updated_at: "t",
  visibility: "public" as const,
  disabled: false,
  featured: 0,
  metadata: { mirrors: {}, primary_mirror: "", tags },
});
const tagsOf = async (id: string) => (await productsTable.listByTag(id)).map((p) => p.product_id);
const carried = async (id: string) =>
  (await productsTable.listByAccount("a")).products.find((p) => p.product_id === id)?.metadata.tags;

beforeEach(async () => {
  useTestCatalog();
  await batch([
    ...["sea", "ocean"].map((t) => ({
      sql: "INSERT INTO keywords (term, category, status) VALUES (?, 'domain', 'permitted')",
      params: [t],
    })),
  ]);
  await tagsTable.suggest("seas", "alice");
  await productsTable.create(product("p1", ["ocean", "seas"]), { actor: "tester", source: "user" });
  await productsTable.create(product("p2", ["seas", "sea"]), { actor: "tester", source: "user" });
});

test("merging a suggestion rewrites the products that carry it, and undoing puts it back", async () => {
  const merged = await deleteTag(ROOT, "seas", { replace_with: ["sea"] });
  expect(merged).toMatchObject({ ok: true });
  expect(await carried("p1")).toEqual(["ocean", "sea"]);
  expect(await carried("p2")).toEqual(["sea"]);
  expect(await tagsOf("seas")).toEqual([]);
  expect((await tagsTable.listAll()).find((t) => t.tag_id === "seas")).toMatchObject({
    outcome: "merged",
    merged_into: ["sea"],
  });

  const undone = await updateTag(ROOT, "seas", { pending: true });
  expect(undone.ok).toBe(true);
  expect(await carried("p1")).toEqual(["ocean", "seas"]);
  expect(await carried("p2")).toEqual(["sea", "seas"]);
  expect((await tagsTable.listAll()).find((t) => t.tag_id === "seas")).toMatchObject({ pending: true });
});

test("rejecting a suggestion takes it off every product, and undoing restores it", async () => {
  expect((await deleteTag(ROOT, "seas", {})).ok).toBe(true);
  expect(await carried("p2")).toEqual(["sea"]);
  expect((await updateTag(ROOT, "seas", { pending: true })).ok).toBe(true);
  expect(await carried("p2")).toEqual(["sea", "seas"]);
});

test("renaming an approved tag adds the new spelling to the list and moves its products", async () => {
  const renamed = await deleteTag(ROOT, "sea", { replace_with: ["marine"], approved: "true" });
  expect(renamed.ok).toBe(true);
  expect(await carried("p2")).toEqual(["seas", "marine"]);
  const marine = (await tagsTable.listAll()).find((t) => t.tag_id === "marine");
  expect(marine).toMatchObject({ category: "domain", reviewed_by: "root" });
  expect(marine).not.toHaveProperty("outcome");

  expect((await updateTag(ROOT, "sea", { pending: true })).ok).toBe(true);
  expect((await tagsTable.listAll()).find((t) => t.tag_id === "sea")).toMatchObject({ category: "domain" });
  expect(await carried("p2")).toEqual(["seas", "sea"]);
});

test("approving a suggestion changes no product", async () => {
  expect((await updateTag(ROOT, "seas", { pending: false, category: "domain" })).ok).toBe(true);
  expect(await carried("p1")).toEqual(["ocean", "seas"]);
});
