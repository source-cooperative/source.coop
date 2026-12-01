/** @jest-environment node */
import type { Product } from "@/types";
import { anyPendingTags, hidePendingTags, tagProps, tagsTable } from "./tags";
import { useTestCatalog } from "../__test-helpers__/d1";

jest.mock("@/lib/logging", () => ({ LOGGER: { error: jest.fn(), info: jest.fn() } }));

const product = (tags?: string[]) =>
  ({ account_id: "a", product_id: "p", metadata: { mirrors: {}, tags } }) as unknown as Product;

describe("with the tag list stubbed", () => {
  beforeEach(() => {
    jest.spyOn(tagsTable, "listAll").mockResolvedValue([
      { tag_id: "ocean" },
      { tag_id: "sea-ice", pending: true },
    ]);
  });
  afterEach(() => jest.restoreAllMocks());

  test("takes pending tags off, leaving the rest of the product", async () => {
    const [shown] = await hidePendingTags([product(["ocean", "sea-ice"])]);
    expect(shown.metadata).toEqual({ mirrors: {}, tags: ["ocean"] });
  });

  test("keeps them on a product `keep` picks", async () => {
    const stored = product(["ocean", "sea-ice"]);
    expect(await hidePendingTags([stored], () => true)).toEqual([stored]);
  });

  test("the form gets approved tags with their categories, and only the product's own pending ones", () => {
    const tags = [
      { tag_id: "ocean", category: "domain" as const },
      { tag_id: "sea-ice", pending: true },
      { tag_id: "someone else's", pending: true },
      { tag_id: "sea", outcome: "rejected" as const },
      { tag_id: "seas", outcome: "merged" as const },
      { tag_id: "climate", outcome: "approved" as const },
    ];
    expect(tagProps(tags, ["ocean", "sea-ice"]).tagOptions).toEqual(["ocean", "climate"]);
    expect(tagProps(tags.slice(0, 3), ["ocean", "sea-ice"])).toEqual({
      tagOptions: ["ocean"],
      tagCategories: { ocean: "domain" },
      pendingTags: ["sea-ice"],
    });
    expect(tagProps(tags).pendingTags).toEqual([]);
  });

  test("shows products as they are when the tag table can't be read", async () => {
    jest.spyOn(tagsTable, "listAll").mockRejectedValue(new Error("AccessDenied"));
    const stored = [product(["ocean", "sea-ice"])];
    expect(await hidePendingTags(stored)).toBe(stored);
  });

  test("returns products without pending tags as they are", async () => {
    const stored = [product(["ocean"]), product()];
    const shown = await hidePendingTags(stored);
    expect(shown[0]).toBe(stored[0]);
    expect(shown[1]).toBe(stored[1]);
  });

  test("says whether any tag is pending, and no when the table can't be read", async () => {
    expect(await anyPendingTags()).toBe(true);
    jest.spyOn(tagsTable, "listAll").mockResolvedValue([{ tag_id: "ocean" }]);
    expect(await anyPendingTags()).toBe(false);
    jest.spyOn(tagsTable, "listAll").mockRejectedValue(new Error("AccessDenied"));
    expect(await anyPendingTags()).toBe(false);
  });
});

describe("the tag table", () => {
  const find = async (id: string) => (await tagsTable.listAll()).find((t) => t.tag_id === id);

  beforeEach(() => {
    useTestCatalog();
  });

  test("adds a suggestion as pending, and leaves an existing tag as it is", async () => {
    const added = await tagsTable.suggest("sst", "alice");
    expect(added).toEqual({ tag_id: "sst", pending: true, suggested_by: "alice", suggested_at: expect.any(String) });
    expect(await find("sst")).toEqual(added);
    expect(await tagsTable.suggest("sst", "bob")).toEqual({ tag_id: "sst" });
    expect((await find("sst"))?.suggested_by).toBe("alice");
  });

  test("lists tags sorted by id, with only the fields each has", async () => {
    await tagsTable.suggest("sea", "alice");
    expect(await tagsTable.transact([tagsTable.createItem("ocean", "root", "domain")])).toBe(true);
    expect(await tagsTable.listAll()).toEqual([
      { tag_id: "ocean", category: "domain", reviewed_by: "root", reviewed_at: expect.any(String) },
      { tag_id: "sea", pending: true, suggested_by: "alice", suggested_at: expect.any(String) },
    ]);
  });

  describe("decideItem", () => {
    test("decides a suggestion only while it is pending", async () => {
      await tagsTable.suggest("sst", "alice");
      const decide = () =>
        tagsTable.transact([
          tagsTable.decideItem("sst", { outcome: "approved", reviewed_by: "root", category: "domain" }),
        ]);
      expect(await decide()).toBe(true);
      expect(await find("sst")).toEqual({
        tag_id: "sst",
        category: "domain",
        suggested_by: "alice",
        suggested_at: expect.any(String),
        outcome: "approved",
        reviewed_by: "root",
        reviewed_at: expect.any(String),
      });
      expect(await decide()).toBe(false);
    });

    test("records a merge with where it went and what it changed", async () => {
      await tagsTable.suggest("seas", "alice");
      const changed = [{ account_id: "a", product_id: "p", added: ["sea"] }];
      await tagsTable.transact([
        tagsTable.decideItem("seas", { outcome: "merged", reviewed_by: "root", merged_into: ["sea"], changed }),
      ]);
      expect(await find("seas")).toMatchObject({ outcome: "merged", merged_into: ["sea"], changed });
    });

    test("decides a listed tag only while it is on the list, keeping its review to restore", async () => {
      await tagsTable.transact([tagsTable.createItem("ocean", "root", "domain")]);
      const decide = () =>
        tagsTable.transact([
          tagsTable.decideItem("ocean", { outcome: "merged", reviewed_by: "bob", previous: {} }),
        ]);
      expect(await decide()).toBe(true);
      expect(await find("ocean")).toMatchObject({ category: "domain", outcome: "merged", previous: {} });
      expect(await decide()).toBe(false);
    });

    test("refuses a tag that does not exist, and a pending one when `previous` says it was listed", async () => {
      expect(await tagsTable.transact([tagsTable.decideItem("nope", { outcome: "rejected", reviewed_by: "r" })])).toBe(false);
      await tagsTable.suggest("sst", "alice");
      expect(
        await tagsTable.transact([tagsTable.decideItem("sst", { outcome: "merged", reviewed_by: "r", previous: {} })])
      ).toBe(false);
    });
  });

  describe("reopenItem", () => {
    const decided = async (reviewed_at: string, previous?: object) => {
      await tagsTable.suggest("sst", "alice");
      await tagsTable.transact([
        tagsTable.decideItem("sst", { outcome: "rejected", reviewed_by: "root", reviewed_at, category: "domain", previous }),
      ]);
    };

    test("puts a rejected suggestion back awaiting review, without its category", async () => {
      await decided("2026-10-27T00:00:00Z");
      expect(await tagsTable.transact([tagsTable.reopenItem("sst", "2026-10-27T00:00:00Z")])).toBe(true);
      expect(await find("sst")).toEqual({
        tag_id: "sst",
        pending: true,
        suggested_by: "alice",
        suggested_at: expect.any(String),
      });
    });

    test("restores a seeded tag, which had no review", async () => {
      await decided("2026-10-27T00:00:00Z");
      await tagsTable.transact([tagsTable.reopenItem("sst", "2026-10-27T00:00:00Z", {})]);
      const tag = await find("sst");
      expect(tag).toMatchObject({ category: "domain" });
      expect(tag).not.toHaveProperty("pending");
      expect(tag).not.toHaveProperty("outcome");
    });

    test("restores the review a tag had before", async () => {
      await decided("2026-10-27T00:00:00Z");
      const previous = { outcome: "approved" as const, reviewed_by: "bob", reviewed_at: "2026-10-01T00:00:00Z" };
      await tagsTable.transact([tagsTable.reopenItem("sst", "2026-10-27T00:00:00Z", previous)]);
      expect(await find("sst")).toMatchObject(previous);
    });

    test("applies only while the decision made then stands", async () => {
      await decided("2026-10-27T00:00:00Z");
      expect(await tagsTable.transact([tagsTable.reopenItem("sst", "2026-10-28T00:00:00Z")])).toBe(false);
      expect(await find("sst")).toMatchObject({ outcome: "rejected" });
    });

    test("refuses a tag nobody has decided", async () => {
      await tagsTable.suggest("sst", "alice");
      expect(await tagsTable.transact([tagsTable.reopenItem("sst", undefined)])).toBe(false);
    });
  });

  test("narrows what a decision changed, only while it stands", async () => {
    await tagsTable.suggest("seas", "alice");
    const changed = [
      { account_id: "a", product_id: "p", added: [] },
      { account_id: "a", product_id: "q", added: [] },
    ];
    await tagsTable.transact([
      tagsTable.decideItem("seas", { outcome: "rejected", reviewed_by: "root", reviewed_at: "t1", changed }),
    ]);
    expect(await tagsTable.transact([tagsTable.changedItem("seas", "t2", [])])).toBe(false);
    expect(await tagsTable.transact([tagsTable.changedItem("seas", "t1", changed.slice(0, 1))])).toBe(true);
    expect((await find("seas"))?.changed).toEqual(changed.slice(0, 1));
  });

  test("a tag a rename adds is on the list with no decision on it, and only while the name is free", async () => {
    expect(await tagsTable.transact([tagsTable.createItem("sea", "root")])).toBe(true);
    const tag = await find("sea");
    expect(tag).toEqual({ tag_id: "sea", reviewed_by: "root", reviewed_at: expect.any(String) });
    expect(await tagsTable.transact([tagsTable.createItem("sea", "bob")])).toBe(false);
  });
});
