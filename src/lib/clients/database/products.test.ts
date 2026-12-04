/** @jest-environment node */
import { ProductsTable } from "./products";
import type { Account, Product, PublicAccount } from "@/types";
import { accountsTable } from "./accounts";
import { batch, transact } from "../d1";
import { useTestCatalog } from "../__test-helpers__/d1";
import { isConditionalCheckFailed } from "./errors";

jest.mock("@/lib/logging", () => ({
  LOGGER: { error: jest.fn(), info: jest.fn() },
}));

jest.mock("./accounts", () => ({
  accountsTable: {
    fetchById: jest.fn().mockResolvedValue(null),
    fetchManyByIds: jest.fn().mockResolvedValue([]),
  },
}));

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    account_id: "kerner-lab",
    product_id: "fields-of-the-world",
    title: "Fields of the World (FTW)",
    description: "A global benchmark dataset for field boundary delineation",
    created_at: "2024-01-01T00:00:00Z",
    updated_at: "2024-01-01T00:00:00Z",
    visibility: "public",
    disabled: false,
    featured: 5,
    metadata: { mirrors: {}, primary_mirror: "test" },
    ...overrides,
  } as Product;
}

const withTags = (tags: string[], extra: Partial<Product> = {}) =>
  makeProduct({ ...extra, metadata: { mirrors: {}, primary_mirror: "", ...extra.metadata, tags } });

const table = new ProductsTable();

beforeEach(async () => {
  useTestCatalog();
  await batch(
    ["ocean", "sea", "ice"].map((term) => ({
      sql: "INSERT INTO keywords (term, status) VALUES (?, 'permitted')",
      params: [term],
    }))
  );
});

describe("create and read", () => {
  it("round-trips a product with its mirrors, tags in order, and DOI", async () => {
    const product = makeProduct({
      metadata: {
        mirrors: {
          "aws-us-east-1": { connection_id: "c1", prefix: "kerner-lab/ftw/", is_primary: true },
          c2: { connection_id: "c2", prefix: "kerner-lab/ftw/", is_primary: false },
        },
        primary_mirror: "aws-us-east-1",
        tags: ["sea", "ocean"],
        doi: "10.1234/ftw",
      },
    });
    await table.create(product);
    const stored = (await table.listByAccount("kerner-lab")).products[0];
    expect(stored).toEqual(product);
  });

  it("leaves tags off a product that has none", async () => {
    await table.create(makeProduct());
    expect((await table.listByAccount("kerner-lab")).products[0].metadata).not.toHaveProperty("tags");
  });

  it("refuses to create a product twice", async () => {
    await table.create(makeProduct());
    await expect(table.create(makeProduct())).rejects.toThrow();
  });

  it("refuses a tag nobody has suggested", async () => {
    await expect(table.create(withTags(["nope"]))).rejects.toThrow(/FOREIGN KEY/);
    expect((await table.listByAccount("kerner-lab")).products).toEqual([]);
  });
});

describe("listPublic", () => {
  beforeEach(async () => {
    await table.create(withTags(["ocean"], { product_id: "a", title: "Sea Ice Extent", description: "Monthly", featured: 0 }));
    await table.create(withTags(["ocean", "sea"], { product_id: "b", title: "Chlorophyll", description: "Daily", featured: 2 }));
    await table.create(makeProduct({ product_id: "c", title: "Fields", featured: 9 }));
    await table.create(makeProduct({ product_id: "d", visibility: "unlisted" as never, featured: 9 }));
  });
  const ids = (r: { products: Product[] }) => r.products.map((p) => p.product_id);

  it("lists public products, featured first, then by id", async () => {
    expect(ids(await table.listPublic())).toEqual(["c", "b", "a"]);
  });

  it("lists only featured products on request", async () => {
    expect(ids(await table.listPublic(50, undefined, { featuredOnly: true }))).toEqual(["c", "b"]);
  });

  it("searches case-insensitively across title, description and ids", async () => {
    expect(ids(await table.listPublic(50, undefined, { search: "SEA ICE" }))).toEqual(["a"]);
    expect(ids(await table.listPublic(50, undefined, { search: "kerner-lab/" }))).toEqual([]);
    expect(ids(await table.listPublic(50, undefined, { search: "boundary" }))).toEqual(["c"]);
  });

  it("takes a search longer than a LIKE pattern may be", async () => {
    expect(ids(await table.listPublic(50, undefined, { search: "x".repeat(200) }))).toEqual([]);
  });

  it("keeps products carrying every tag asked for", async () => {
    expect(ids(await table.listPublic(50, undefined, { tags: "ocean" }))).toEqual(["b", "a"]);
    expect(ids(await table.listPublic(50, undefined, { tags: "ocean, sea" }))).toEqual(["b"]);
  });

  it("pages with a cursor until the end", async () => {
    const first = await table.listPublic(2);
    expect(ids(first)).toEqual(["c", "b"]);
    const second = await table.listPublic(2, first.lastEvaluatedKey);
    expect(ids(second)).toEqual(["a"]);
    expect(second.lastEvaluatedKey).toBeUndefined();
  });
});

describe("listByAccount", () => {
  it("lists one account's products by id, paging with a cursor", async () => {
    for (const id of ["b", "a", "c"]) await table.create(makeProduct({ product_id: id }));
    await table.create(makeProduct({ account_id: "other", product_id: "z" }));
    const first = await table.listByAccount("kerner-lab", 2);
    expect(first.products.map((p) => p.product_id)).toEqual(["a", "b"]);
    const rest = await table.listByAccount("kerner-lab", 2, first.lastEvaluatedKey);
    expect(rest.products.map((p) => p.product_id)).toEqual(["c"]);
    expect(rest.lastEvaluatedKey).toBeUndefined();
    expect((await table.listByAccountAll("kerner-lab")).length).toBe(3);
  });
});

describe("listProductsByConnectionId", () => {
  it("matches a mirror's connection_id, not its key", async () => {
    const mirrors = (key: string, connection_id: string) => ({
      [key]: { connection_id, prefix: "p/", is_primary: true },
    });
    await table.create(
      makeProduct({ product_id: "a", metadata: { mirrors: mirrors("aws-us-east-1", "conn-1"), primary_mirror: "aws-us-east-1" } })
    );
    await table.create(
      makeProduct({ product_id: "b", metadata: { mirrors: mirrors("conn-1", "conn-2"), primary_mirror: "conn-1" } })
    );
    expect((await table.listProductsByConnectionId("conn-1")).map((p) => p.product_id)).toEqual(["a"]);
  });
});

describe("update", () => {
  it("replaces fields, mirrors and tags, and bumps updated_at", async () => {
    await table.create(withTags(["ocean", "sea"]));
    const updated = await table.update(
      withTags(["ice"], {
        title: "New",
        metadata: {
          mirrors: { c: { connection_id: "c", prefix: "x/", is_primary: true } },
          primary_mirror: "c",
          tags: ["ice"],
        },
      })
    );
    expect(updated).toMatchObject({ title: "New", featured: 5, metadata: { primary_mirror: "c", tags: ["ice"] } });
    expect(Object.keys(updated.metadata.mirrors)).toEqual(["c"]);
    expect(updated.updated_at).not.toBe("2024-01-01T00:00:00Z");
  });

  it("refuses a write when the product changed since it was read", async () => {
    await table.create(makeProduct());
    await table.update(makeProduct({ title: "Theirs" }), { expectedUpdatedAt: "2024-01-01T00:00:00Z" });
    const error = await table
      .update(makeProduct({ title: "Mine" }), { expectedUpdatedAt: "2024-01-01T00:00:00Z" })
      .catch((e) => e);
    expect(isConditionalCheckFailed(error)).toBe(true);
    expect((await table.listByAccount("kerner-lab")).products[0].title).toBe("Theirs");
  });

  it("refuses to update a product that is gone", async () => {
    const error = await table.update(makeProduct()).catch((e) => e);
    expect(isConditionalCheckFailed(error)).toBe(true);
  });

  it("changes nothing when a tag in the update is not known", async () => {
    await table.create(withTags(["ocean"]));
    await expect(table.update(withTags(["nope"], { title: "New" }))).rejects.toThrow();
    const [stored] = (await table.listByAccount("kerner-lab")).products;
    expect(stored).toMatchObject({ title: "Fields of the World (FTW)", metadata: { tags: ["ocean"] } });
  });
});

describe("tags", () => {
  beforeEach(async () => {
    await table.create(withTags(["ocean", "sea"], { product_id: "a" }));
    await table.create(withTags(["ocean"], { product_id: "b", visibility: "restricted" as never }));
    await table.create(makeProduct({ product_id: "c" }));
  });

  it("lists tagged products and those carrying a tag, whatever their visibility", async () => {
    expect((await table.listTagged()).map((p) => p.product_id)).toEqual(["a", "b"]);
    expect((await table.listByTag("sea")).map((p) => p.product_id)).toEqual(["a"]);
  });

  describe("setTagsItem", () => {
    const tagsOf = async (id: string) =>
      (await table.listByAccount("kerner-lab")).products.find((p) => p.product_id === id)!.metadata.tags;

    it("replaces the tags while they are still as read", async () => {
      expect(await transact([table.setTagsItem("kerner-lab", "a", ["ocean", "sea"], ["ice", "ocean"])])).toBe(true);
      expect(await tagsOf("a")).toEqual(["ice", "ocean"]);
    });

    it("is refused, writing nothing, once the tags have moved on", async () => {
      expect(
        await transact([
          table.setTagsItem("kerner-lab", "b", ["ocean"], ["ice"]),
          table.setTagsItem("kerner-lab", "a", ["sea"], ["ice"]),
        ])
      ).toBe(false);
      expect(await tagsOf("b")).toEqual(["ocean"]);
      expect(await tagsOf("a")).toEqual(["ocean", "sea"]);
    });

    it("matches a product with no tags as []", async () => {
      expect(await transact([table.setTagsItem("kerner-lab", "c", [], ["ice"])])).toBe(true);
      expect(await tagsOf("c")).toEqual(["ice"]);
      expect(await transact([table.setTagsItem("kerner-lab", "c", [], ["sea"])])).toBe(false);
    });

    it("is refused for a product that is gone", async () => {
      expect(await transact([table.setTagsItem("kerner-lab", "zzz", [], ["ice"])])).toBe(false);
    });
  });
});

describe("delete", () => {
  it("removes the product with its mirrors and tags", async () => {
    await table.create(
      withTags(["ocean"], {
        metadata: { mirrors: { c: { connection_id: "c", prefix: "x/", is_primary: true } }, primary_mirror: "c", tags: ["ocean"] },
      })
    );
    await table.delete("kerner-lab", "fields-of-the-world");
    expect((await table.listByAccount("kerner-lab")).products).toEqual([]);
    expect(await table.listByTag("ocean")).toEqual([]);
    expect((await table.listProductsByConnectionId("c"))).toEqual([]);
  });
});

describe("ProductsTable account attachment", () => {
  // Products reach client components whole, so whatever account rides along
  // is serialized into the page for anyone who loads it.
  const account = {
    account_id: "kerner-lab",
    type: "organization",
    name: "Kerner Lab",
    disabled: false,
    created_at: "2024-01-01T00:00:00Z",
    updated_at: "2024-01-01T00:00:00Z",
    emails: [
      {
        address: "lab@example.com",
        is_primary: true,
        verified: true,
        added_at: "2024-01-01T00:00:00Z",
      },
    ],
    identity_id: "ory-kerner",
    flags: ["admin"],
    metadata_private: { note: "secret" },
    metadata_public: { bio: "Fields" },
  } as unknown as Account;
  const expected = {
    account_id: "kerner-lab",
    type: "organization",
    name: "Kerner Lab",
    disabled: false,
    metadata_public: { bio: "Fields" },
    profile_image: undefined,
  };

  it("attaches only the public view to a fetched product", async () => {
    await table.create(makeProduct());
    (accountsTable.fetchById as jest.Mock).mockResolvedValueOnce(account);
    expect((await table.fetchById("kerner-lab", "fields-of-the-world"))?.account).toEqual(expected);
  });

  it("attaches only the public view to listed products", async () => {
    (accountsTable.fetchManyByIds as jest.Mock).mockResolvedValueOnce([account]);
    const [product] = await table.attachAccounts([makeProduct()]);
    expect(product.account).toEqual(expected);
  });

  // isProductDisabled reads product.account, so a product that slips through
  // without one would be treated as enabled and leak. Fail closed instead.
  it("drops listed products whose account can't be found", async () => {
    (accountsTable.fetchManyByIds as jest.Mock).mockResolvedValueOnce([]);
    expect(await table.attachAccounts([makeProduct()])).toEqual([]);
  });

  it("returns nothing for a fetched product whose account can't be found", async () => {
    await table.create(makeProduct());
    (accountsTable.fetchById as jest.Mock).mockResolvedValueOnce(null);
    expect(await table.fetchById("kerner-lab", "fields-of-the-world")).toBeNull();
  });

  it("returns nothing for a product that doesn't exist", async () => {
    (accountsTable.fetchById as jest.Mock).mockResolvedValueOnce(account);
    expect(await table.fetchById("kerner-lab", "nope")).toBeNull();
  });

  it("keeps a full account from passing as a public one", () => {
    // @ts-expect-error a full account carries emails, flags and its Ory identity
    const leak: PublicAccount = account;
    expect(leak).toBe(account);
  });
});
