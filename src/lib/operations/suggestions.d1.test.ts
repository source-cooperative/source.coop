/** @jest-environment node */
// Runs the suggestion operations against real tables, since what they promise
// — a suggestion changes nothing until accepted, and accepting is atomic — is
// the database's doing as much as the code's.
import { batch } from "@/lib/clients/d1";
import { productsTable } from "@/lib/clients/database/products";
import { productEventsTable } from "@/lib/clients/database/product-events";
import { suggestionsTable } from "@/lib/clients/database/suggestions";
import { useTestCatalog } from "@/lib/clients/__test-helpers__/d1";
import { listProductEvents } from "./product-events";
import { createSuggestion, decideSuggestion, decideSuggestions, listSuggestions } from "./suggestions";

jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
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
const PIPELINE = {
  identity_id: null,
  pipeline: { repository: "o/r", actor: "pipeline:github:o/r" },
} as never;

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
  metadata: { mirrors: {}, primary_mirror: "", tags: ["ocean"] },
};

const suggest = (session: unknown, input: object) =>
  createSuggestion(session as never, "alice", "p", { attribute: "title", op: "replace", value: "Two", ...input });
const ok = <T,>(r: { ok: boolean; value?: T }) => {
  if (!r.ok) throw new Error(JSON.stringify(r));
  return r.value as T;
};

beforeEach(async () => {
  useTestCatalog();
  await batch(
    ["ocean", "sea"].map((term) => ({
      sql: "INSERT INTO keywords (term, status) VALUES (?, 'permitted')",
      params: [term],
    }))
  );
  await productsTable.create(base, { actor: "alice", source: "user" });
  // A suggestion made in the same millisecond as a change to its field counts
  // as out of date, so let the product's own history settle first.
  await new Promise((resolve) => setTimeout(resolve, 2));
});

const title = async () => (await productsTable.fetchById("alice", "p"))!.title;

describe("suggesting", () => {
  test("changes nothing until a maintainer accepts", async () => {
    const { suggestion, created } = ok(await suggest(VISITOR, { reasoning: "typo" }));
    expect(created).toBe(true);
    expect(suggestion).toMatchObject({ status: "pending", created_by: "mallory", value: "Two", reasoning: "typo" });
    expect(await title()).toBe("One");
  });

  test("returns your own waiting suggestion for the same change, so a retry is safe", async () => {
    const first = ok(await suggest(VISITOR, {}));
    const again = ok(await suggest(VISITOR, {}));
    expect(again).toMatchObject({ created: false, suggestion: { id: first.suggestion.id } });
  });

  test("never hands back what someone else suggested", async () => {
    const theirs = ok(await suggest(VISITOR, { reasoning: "private" }));
    const mine = ok(await suggest(person("bob"), {}));
    expect(mine.created).toBe(true);
    expect(mine.suggestion).toMatchObject({ created_by: "bob", reasoning: null });
    expect(mine.suggestion.id).not.toBe(theirs.suggestion.id);
  });

  test("does not propose again what a maintainer rejected for the same input", async () => {
    const { suggestion } = ok(await suggest(PIPELINE, { input_hash: "h1" }));
    ok(await decideSuggestion(OWNER, "alice", "p", suggestion.id, { status: "rejected", decision_note: "no" }));
    const again = ok(await suggest(PIPELINE, { input_hash: "h1", value: "Different" }));
    expect(again).toMatchObject({ created: false, suggestion: { status: "rejected", decision_note: "no" } });
    expect(ok(await suggest(PIPELINE, { input_hash: "h2" })).created).toBe(true);
  });

  test("limits how many a person may have waiting, but not another's", async () => {
    for (let i = 0; i < 5; i++) ok(await suggest(VISITOR, { value: `T${i}` }));
    expect(await suggest(VISITOR, { value: "T5" })).toMatchObject({ ok: false, error: "conflict" });
    ok(await suggest(person("bob"), { value: "T5" }));
  });

  test("counts what waits on a product for its maintainers, and drops what was decided or went stale", async () => {
    const waiting = () => suggestionsTable.countWaiting("alice/p");
    expect(await waiting()).toBe(0);
    const { suggestion } = ok(await suggest(VISITOR, { value: "A" }));
    ok(await suggest(person("bob"), { attribute: "keywords", op: "append", value: "sea" }));
    expect(await waiting()).toBe(2);
    ok(await decideSuggestion(OWNER, "alice", "p", suggestion.id, { status: "rejected" }));
    expect(await waiting()).toBe(1);
  });

  test("takes a pipeline's token, and nobody who is not signed in", async () => {
    expect(ok(await suggest(PIPELINE, {})).suggestion.created_by).toBe("pipeline:github:o/r");
    expect(await suggest(null, {})).toMatchObject({ ok: false, error: "unauthenticated" });
  });

  test.each([
    ["an op the attribute does not take", { attribute: "title", op: "append", value: "x" }],
    ["an empty title", { value: "  " }],
    ["a malformed DOI", { attribute: "doi", value: "nope" }],
    ["the value it already has", { value: "One" }],
    ["a tag it already has", { attribute: "keywords", op: "append", value: "Ocean" }],
    ["a tag it does not have", { attribute: "keywords", op: "remove", value: "sea" }],
    ["a tag nobody has listed", { attribute: "keywords", op: "append", value: "unlisted" }],
  ])("refuses %s", async (_, input) => {
    expect(await suggest(VISITOR, input)).toMatchObject({ ok: false, error: "invalid" });
  });
});

describe("listing", () => {
  test("shows a maintainer everyone's and anyone else their own", async () => {
    ok(await suggest(VISITOR, { value: "A" }));
    ok(await suggest(PIPELINE, { value: "B" }));
    const values = async (s: unknown) =>
      ok<{ items: { value: string }[] }>(await listSuggestions(s as never, "alice", "p", {})).items.map((i) => i.value);
    expect((await values(OWNER)).sort()).toEqual(["A", "B"]);
    expect(await values(VISITOR)).toEqual(["A"]);
    expect(await values(PIPELINE)).toEqual(["B"]);
  });

  test("pages to the end and filters by status", async () => {
    for (const v of ["A", "B", "C"]) ok(await suggest(PIPELINE, { value: v }));
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const page: { items: { value: string }[]; next_cursor: string | null } = ok(
        await listSuggestions(OWNER, "alice", "p", { limit: "2", status: "pending", ...(cursor && { cursor }) })
      );
      seen.push(...page.items.map((i) => i.value));
      cursor = page.next_cursor;
    } while (cursor);
    expect(seen).toEqual(["C", "B", "A"]);
    expect(ok<{ items: unknown[] }>(await listSuggestions(OWNER, "alice", "p", { status: "accepted" })).items).toEqual([]);
  });
});

describe("deciding", () => {
  test("accepting applies the change and the history says where it came from", async () => {
    const { suggestion } = ok(await suggest(PIPELINE, { reasoning: "clearer" }));
    expect(await decideSuggestion(OWNER, "alice", "p", suggestion.id, { status: "accepted" })).toMatchObject({
      ok: true,
      value: { status: "accepted", decided_by: "alice" },
    });
    expect(await title()).toBe("Two");
    const [latest] = await productEventsTable.list("alice/p", 1);
    expect(latest).toMatchObject({
      attribute: "title",
      actor: "alice",
      source: "accepted-suggestion",
      suggestion_id: suggestion.id,
      old_value: '"One"',
      new_value: '"Two"',
    });
    const history = ok<{ items: { suggestion_id: string | null }[] }>(
      await listProductEvents(OWNER, "alice", "p", {})
    );
    expect(history.items[0].suggestion_id).toBe(suggestion.id);
  });

  test("accepting a tag adds it, last, and removing one takes it away", async () => {
    const add = ok(await suggest(PIPELINE, { attribute: "keywords", op: "append", value: "Sea" })).suggestion;
    ok(await decideSuggestion(OWNER, "alice", "p", add.id, { status: "accepted" }));
    expect((await productsTable.fetchById("alice", "p"))!.metadata.tags).toEqual(["ocean", "sea"]);
    const drop = ok(await suggest(PIPELINE, { attribute: "keywords", op: "remove", value: "ocean" })).suggestion;
    ok(await decideSuggestion(OWNER, "alice", "p", drop.id, { status: "accepted" }));
    expect((await productsTable.fetchById("alice", "p"))!.metadata.tags).toEqual(["sea"]);
  });

  test("accepting a DOI removal clears it", async () => {
    await productsTable.update(
      { ...base, metadata: { ...base.metadata, doi: "10.1234/abc" } },
      undefined,
      { actor: "alice", source: "user" }
    );
    const { suggestion } = ok(await suggest(PIPELINE, { attribute: "doi", op: "remove", value: null }));
    ok(await decideSuggestion(OWNER, "alice", "p", suggestion.id, { status: "accepted" }));
    expect((await productsTable.fetchById("alice", "p"))!.metadata.doi).toBeUndefined();
  });

  test("refuses to accept once the product has changed, and says the suggestion is stale", async () => {
    const { suggestion } = ok(await suggest(PIPELINE, {}));
    await productsTable.update({ ...base, title: "Edited" }, undefined, { actor: "alice", source: "user" });
    expect(await decideSuggestion(OWNER, "alice", "p", suggestion.id, { status: "accepted" })).toMatchObject({
      ok: false,
      error: "conflict",
    });
    expect(await title()).toBe("Edited");
    const stale = ok<{ items: { id: string }[] }>(await listSuggestions(OWNER, "alice", "p", { status: "stale" }));
    expect(stale.items.map((i) => i.id)).toEqual([suggestion.id]);
    // A stale suggestion can still be turned down, and a fresh one proposed.
    expect(await decideSuggestion(OWNER, "alice", "p", suggestion.id, { status: "rejected" })).toMatchObject({ ok: true });
    expect(ok(await suggest(PIPELINE, {})).created).toBe(true);
  });

  test("a rejected suggestion can be reconsidered", async () => {
    const { suggestion } = ok(await suggest(PIPELINE, {}));
    ok(await decideSuggestion(OWNER, "alice", "p", suggestion.id, { status: "rejected", decision_note: "no" }));
    expect(await decideSuggestion(OWNER, "alice", "p", suggestion.id, { status: "pending" })).toMatchObject({
      ok: true,
      value: { status: "pending", decided_by: null, decision_note: null },
    });
    // Asking again for what it already is changes nothing.
    expect(await decideSuggestion(OWNER, "alice", "p", suggestion.id, { status: "pending" })).toMatchObject({ ok: true });
  });

  test("an accepted suggestion can be reconsidered: the field goes back, it waits again, and the history says so", async () => {
    const { suggestion } = ok(await suggest(PIPELINE, {}));
    ok(await decideSuggestion(OWNER, "alice", "p", suggestion.id, { status: "accepted" }));
    expect(await title()).toBe("Two");
    expect(await decideSuggestion(OWNER, "alice", "p", suggestion.id, { status: "pending" })).toMatchObject({
      ok: true,
      value: { status: "pending", decided_by: null },
    });
    expect(await title()).toBe("One");
    const history = ok<{ items: { attribute: string; old_value: unknown; new_value: unknown; source: string }[] }>(
      await listProductEvents(OWNER, "alice", "p", {})
    );
    expect(history.items[0]).toMatchObject({ attribute: "title", old_value: "Two", new_value: "One", source: "user" });
    // Back to waiting, not out of date, so it can be accepted again.
    expect(ok<{ items: unknown[] }>(await listSuggestions(OWNER, "alice", "p", { status: "pending" })).items).toHaveLength(1);
    ok(await decideSuggestion(OWNER, "alice", "p", suggestion.id, { status: "accepted" }));
    expect(await title()).toBe("Two");
  });

  test("an accepted suggestion cannot be reconsidered once its field was changed since", async () => {
    const { suggestion } = ok(await suggest(PIPELINE, {}));
    ok(await decideSuggestion(OWNER, "alice", "p", suggestion.id, { status: "accepted" }));
    await productsTable.update({ ...base, title: "Edited" }, undefined, { actor: "alice", source: "user" });
    expect(await decideSuggestion(OWNER, "alice", "p", suggestion.id, { status: "pending" })).toMatchObject({ ok: false, error: "conflict" });
    expect(await title()).toBe("Edited");
    const accepted = ok<{ items: { reconsiderable: boolean }[] }>(await listSuggestions(OWNER, "alice", "p", { status: "accepted" }));
    expect(accepted.items[0].reconsiderable).toBe(false);
  });

  test("reconsidering an accepted tag takes it away again, and a removed one comes back", async () => {
    const add = ok(await suggest(PIPELINE, { attribute: "keywords", op: "append", value: "Sea" })).suggestion;
    ok(await decideSuggestion(OWNER, "alice", "p", add.id, { status: "accepted" }));
    ok(await decideSuggestion(OWNER, "alice", "p", add.id, { status: "pending" }));
    expect((await productsTable.fetchById("alice", "p"))!.metadata.tags).toEqual(["ocean"]);
    const drop = ok(await suggest(PIPELINE, { attribute: "keywords", op: "remove", value: "ocean" })).suggestion;
    ok(await decideSuggestion(OWNER, "alice", "p", drop.id, { status: "accepted" }));
    ok(await decideSuggestion(OWNER, "alice", "p", drop.id, { status: "pending" }));
    expect((await productsTable.fetchById("alice", "p"))!.metadata.tags).toEqual(["ocean"]);
  });

  test("deciding several passes over decided ones and counts the ones that went out of date", async () => {
    const a = ok(await suggest(PIPELINE, { attribute: "keywords", op: "append", value: "Sea" })).suggestion;
    const done = ok(await suggest(PIPELINE, { attribute: "keywords", op: "remove", value: "ocean" })).suggestion;
    const old = ok(await suggest(PIPELINE, {})).suggestion;
    ok(await decideSuggestion(OWNER, "alice", "p", done.id, { status: "rejected" }));
    await productsTable.update({ ...base, title: "Edited" }, undefined, { actor: "alice", source: "user" });
    expect(await decideSuggestions(OWNER, "alice", "p", [a.id, done.id, old.id], "accepted")).toMatchObject({
      ok: true,
      value: { decided: 1, out_of_date: 1, failed: 0 },
    });
  });

  test("a providers suggestion can be rejected but not accepted, as products have no such field", async () => {
    const created = await suggestionsTable.create({
      product_id: "alice/p",
      account_id: "alice",
      attribute: "providers",
      op: "replace",
      value: [{ name: "Someone" }],
      created_by: "pipeline:metadata-catalog-import",
    });
    expect(await decideSuggestion(OWNER, "alice", "p", created.id, { status: "accepted" })).toMatchObject({ ok: false, error: "conflict" });
    expect(await decideSuggestion(OWNER, "alice", "p", created.id, { status: "rejected" })).toMatchObject({ ok: true });
  });

  test("accepting one suggestion leaves those about other fields, and tags, ready", async () => {
    const t = ok(await suggest(PIPELINE, {})).suggestion;
    const d = ok(await suggest(PIPELINE, { attribute: "description", value: "Better" })).suggestion;
    const k = ok(await suggest(PIPELINE, { attribute: "keywords", op: "append", value: "sea" })).suggestion;
    ok(await decideSuggestion(OWNER, "alice", "p", t.id, { status: "accepted" }));
    const states = ok<{ items: { id: string; status: string }[] }>(await listSuggestions(OWNER, "alice", "p", { status: "pending" }));
    expect(states.items.map((i) => i.id).sort()).toEqual([d.id, k.id].sort());
    ok(await decideSuggestion(OWNER, "alice", "p", d.id, { status: "accepted" }));
    ok(await decideSuggestion(OWNER, "alice", "p", k.id, { status: "accepted" }));
    const product = (await productsTable.fetchById("alice", "p"))!;
    expect([product.title, product.description, product.metadata.tags]).toEqual(["Two", "Better", ["ocean", "sea"]]);
  });

  test("deciding the same way twice is no error; the other way is a conflict", async () => {
    const { suggestion } = ok(await suggest(PIPELINE, {}));
    ok(await decideSuggestion(OWNER, "alice", "p", suggestion.id, { status: "accepted" }));
    expect(await decideSuggestion(OWNER, "alice", "p", suggestion.id, { status: "accepted" })).toMatchObject({ ok: true });
    expect(await decideSuggestion(OWNER, "alice", "p", suggestion.id, { status: "rejected" })).toMatchObject({
      ok: false,
      error: "conflict",
    });
    expect((await productEventsTable.list("alice/p", 100)).filter((e) => e.suggestion_id)).toHaveLength(1);
  });

  test("is for maintainers only, never the pipeline", async () => {
    const { suggestion } = ok(await suggest(VISITOR, {}));
    expect(await decideSuggestion(VISITOR, "alice", "p", suggestion.id, { status: "accepted" })).toMatchObject({
      ok: false,
      error: "forbidden",
    });
    expect(await decideSuggestion(PIPELINE, "alice", "p", suggestion.id, { status: "accepted" })).toMatchObject({
      ok: false,
      error: "forbidden",
    });
    expect(await title()).toBe("One");
  });

  test("does not find another product's suggestion under this one", async () => {
    await productsTable.create({ ...base, product_id: "q" }, { actor: "alice", source: "user" });
    const { suggestion } = ok(await suggest(VISITOR, {}));
    expect(await decideSuggestion(OWNER, "alice", "q", suggestion.id, { status: "rejected" })).toMatchObject({
      ok: false,
      error: "not_found",
    });
  });
});
