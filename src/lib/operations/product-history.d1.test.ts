/** @jest-environment node */
import { productsTable } from "@/lib/clients/database/products";
import { useTestCatalog } from "@/lib/clients/__test-helpers__/d1";
import { createObservation } from "./observations";
import { listProductHistory, type HistoryEntry } from "./product-history";

jest.mock("@/lib/logging", () => ({ LOGGER: { error: jest.fn(), info: jest.fn(), warn: jest.fn() } }));
jest.mock("@/lib/clients/database/accounts", () => ({
  accountsTable: {
    fetchById: jest.fn(async (id: string) => ({ account_id: id, type: "individual", name: id, disabled: false })),
    fetchManyByIds: jest.fn(async () => []),
  },
}));

const person = (account_id: string) => ({ identity_id: account_id, account: { account_id, flags: [] } }) as never;
const OWNER = person("alice");
const VISITOR = person("mallory");
const PIPELINE = { identity_id: null, pipeline: { repository: "o/r", actor: "pipeline:github:o/r" } } as never;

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

const observe = (key: string, value: unknown, observed_at: string, source = "s3-inventory") =>
  createObservation(PIPELINE, "alice", "p", { key, value, source, coverage: "complete", observed_at });

const history = async (query: object = {}, session: unknown = OWNER) => {
  const r = await listProductHistory(session as never, "alice", "p", query);
  if (!r.ok) throw new Error(JSON.stringify(r));
  return r.value;
};
const fields = (items: HistoryEntry[]) => items.map((e) => `${e.kind}:${e.field}`);

beforeEach(async () => {
  useTestCatalog();
  await productsTable.create(base, { actor: "alice", source: "user" });
});

describe("what it lists", () => {
  test("merges edits and observations, newest first, one entry per field", async () => {
    await observe("object_count", 118, "2026-01-01T00:00:00.000Z");
    await observe("object_count", 124, "2026-02-01T00:00:00.000Z");
    await observe("total_bytes", 5, "2026-02-01T00:00:00.000Z");
    await productsTable.update({ ...base, title: "Two" }, undefined, { actor: "alice", source: "user" });

    const { items } = await history();
    expect(items[0]).toMatchObject({ kind: "edit", field: "title", old_value: "One", new_value: "Two", actor: "alice" });
    expect(fields(items.slice(1))).toEqual(
      expect.arrayContaining(["observation:object_count", "observation:total_bytes"])
    );
    expect(items.filter((e) => e.field === "object_count").map((e) => [e.old_value, e.new_value])).toEqual([
      [118, 124],
      [null, 118],
    ]);
  });

  test("leaves out an observation that repeats the value before it", async () => {
    await observe("object_count", 5, "2026-01-01T00:00:00.000Z");
    await observe("object_count", 5, "2026-02-01T00:00:00.000Z");
    await observe("object_count", 6, "2026-03-01T00:00:00.000Z");

    const counts = (await history({ kind: "observation" })).items;
    expect(counts.map((e) => [e.old_value, e.new_value])).toEqual([
      [5, 6],
      [null, 5],
    ]);
  });

  test("compares a source with itself, not with another", async () => {
    await observe("object_count", 5, "2026-01-01T00:00:00.000Z", "s3-inventory");
    await observe("object_count", 5, "2026-02-01T00:00:00.000Z", "metadata-catalog");
    expect((await history({ kind: "observation" })).items).toHaveLength(2);
  });

  test("keeps the kinds apart when asked", async () => {
    await observe("object_count", 5, "2026-01-01T00:00:00.000Z");
    await productsTable.update({ ...base, title: "Two" }, undefined, { actor: "alice", source: "user" });

    expect(fields((await history({ kind: "observation" })).items)).toEqual(["observation:object_count"]);
    const edits = (await history({ kind: "edit" })).items;
    expect(edits.length).toBeGreaterThan(0);
    expect(edits.every((e) => e.kind === "edit")).toBe(true);
    expect((await history({ kind: "suggestion" })).items).toEqual([]);
  });
});

describe("who may read it", () => {
  test("is people who may edit the product", async () => {
    expect(await listProductHistory(VISITOR, "alice", "p", {})).toMatchObject({ ok: false, error: "forbidden" });
    expect(await listProductHistory(null, "alice", "p", {})).toMatchObject({ ok: false });
    expect(await listProductHistory(OWNER, "alice", "missing", {})).toMatchObject({ ok: false, error: "not_found" });
  });

  test("refuses a kind it does not know and a cursor that is not its own", async () => {
    expect(await listProductHistory(OWNER, "alice", "p", { kind: "gossip" })).toMatchObject({ ok: false, error: "invalid" });
    expect(await listProductHistory(OWNER, "alice", "p", { cursor: "nonsense" })).toMatchObject({ ok: false, error: "invalid" });
  });
});

describe("pages", () => {
  test("resume where the last stopped and never split one moment", async () => {
    for (let day = 1; day <= 5; day++) {
      await observe("object_count", day, `2026-01-0${day}T00:00:00.000Z`);
    }
    // Two keys at one moment: a page that stops between them must take both.
    await observe("total_bytes", 1, "2026-01-05T00:00:00.000Z");

    const first = await history({ kind: "observation", limit: 1 });
    expect(first.items.map((e) => e.at)).toEqual(Array(2).fill("2026-01-05T00:00:00.000Z"));
    expect(first.next_cursor).not.toBeNull();

    const second = await history({ kind: "observation", limit: 2, cursor: first.next_cursor });
    expect(second.items.map((e) => e.new_value)).toEqual([4, 3]);

    const last = await history({ kind: "observation", limit: 50, cursor: second.next_cursor });
    expect(last.items.map((e) => e.new_value)).toEqual([2, 1]);
    expect(last.next_cursor).toBeNull();
  });
});
