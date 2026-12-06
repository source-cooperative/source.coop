/** @jest-environment node */
import { productsTable } from "@/lib/clients/database/products";
import { useTestCatalog } from "@/lib/clients/__test-helpers__/d1";
import { createObservation, listObservations } from "./observations";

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

const observe = (session: unknown, input: object = {}) =>
  createObservation(session as never, "alice", "p", {
    key: "object_count",
    value: 5,
    source: "s3-inventory",
    coverage: "complete",
    observed_at: "2026-01-01T00:00:00.000Z",
    ...input,
  });
const value = <T,>(r: { ok: boolean; value?: T }) => {
  if (!r.ok) throw new Error(JSON.stringify(r));
  return r.value as T;
};
const latest = async (session: unknown = null, query = {}) =>
  value<{ items: { key: string; value: unknown }[] }>(await listObservations(session as never, "alice", "p", query)).items;

beforeEach(async () => {
  useTestCatalog();
  await productsTable.create(base, { actor: "alice", source: "user" });
});

describe("recording", () => {
  test("takes the pipeline's and a maintainer's, and says who", async () => {
    expect(value<{ observation: { created_by: string } }>(await observe(PIPELINE)).observation.created_by).toBe(
      "pipeline:github:o/r"
    );
    expect(value<{ created: boolean }>(await observe(OWNER, { source: "maintainer" })).created).toBe(true);
  });

  test("records the same observation once, however often it is sent", async () => {
    const first = value<{ observation: { id: number }; created: boolean }>(await observe(PIPELINE));
    const again = value<{ observation: { id: number }; created: boolean }>(await observe(PIPELINE, { value: 6 }));
    expect(again).toMatchObject({ created: false, observation: { id: first.observation.id } });
    expect(await latest()).toEqual([expect.objectContaining({ value: 5 })]);
  });

  test("refuses anyone else, and visitors who are not signed in", async () => {
    expect(await observe(VISITOR)).toMatchObject({ ok: false, error: "forbidden" });
    expect(await observe(null)).toMatchObject({ ok: false, error: "unauthenticated" });
  });

  test.each([
    ["a key that is not snake_case", { key: "Object-Count" }],
    ["no value", { value: undefined }],
    ["an unknown coverage", { coverage: "guess" }],
    ["an observation from the future", { observed_at: "2999-01-01T00:00:00.000Z" }],
    ["a value too large", { value: "x".repeat(100_001) }],
  ])("refuses %s", async (_, input) => {
    expect(await observe(PIPELINE, input)).toMatchObject({ ok: false, error: "invalid" });
  });

  test("defaults to now, and a missing product is not found", async () => {
    const { observation } = value<{ observation: { observed_at: string } }>(
      await observe(PIPELINE, { observed_at: undefined })
    );
    expect(Date.now() - Date.parse(observation.observed_at)).toBeLessThan(5000);
    expect(await createObservation(PIPELINE, "alice", "nope", {})).toMatchObject({ ok: false });
  });
});

describe("reading", () => {
  test("shows anyone the latest of each key", async () => {
    await observe(PIPELINE, { value: 5, observed_at: "2026-01-01T00:00:00.000Z" });
    await observe(PIPELINE, { value: 9, observed_at: "2026-02-01T00:00:00.000Z" });
    await observe(PIPELINE, { key: "bytes", value: 100 });
    const items = await latest();
    expect(items.map((i) => [i.key, i.value]).sort()).toEqual([
      ["bytes", 100],
      ["object_count", 9],
    ]);
  });

  test("with a key, shows every observation of it, paged to the end", async () => {
    for (const day of ["01", "02", "03"]) await observe(PIPELINE, { value: Number(day), observed_at: `2026-01-${day}T00:00:00.000Z` });
    const seen: unknown[] = [];
    let cursor: string | null = null;
    do {
      const page: { items: { value: unknown }[]; next_cursor: string | null } = value(
        await listObservations(null, "alice", "p", { key: "object_count", limit: "2", ...(cursor && { cursor }) })
      );
      seen.push(...page.items.map((i) => i.value));
      cursor = page.next_cursor;
    } while (cursor);
    expect(seen).toEqual([3, 2, 1]);
  });

  test("refuses a cursor it did not hand out", async () => {
    expect(await listObservations(null, "alice", "p", { cursor: "nonsense" })).toMatchObject({ ok: false, error: "invalid" });
  });
});
