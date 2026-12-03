import { ProductsTable } from "./products";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import type { Account, Product, PublicAccount } from "@/types";
import { accountsTable } from "./accounts";
import { createMemoizedRead } from "./request-cache";
import { fakeReactCache } from "./__test-helpers__/fake-react-cache";

// Mock CONFIG so BaseTable can construct table name
jest.mock("@/lib/config", () => ({
  CONFIG: {
    environment: { stage: "test" },
    database: {},
    timing: { slowMs: 1e9 },
  },
}));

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
    metadata: { tags: [], mirrors: {}, primary_mirror: "test" },
    ...overrides,
  } as Product;
}

describe("ProductsTable search", () => {
  let mockSend: jest.Mock;
  let table: InstanceType<typeof ProductsTable>;

  beforeEach(() => {
    mockSend = jest.fn();
    const mockClient = { send: mockSend } as unknown as DynamoDBDocumentClient;
    table = new ProductsTable({ client: mockClient });
  });

  describe("buildSearchText via create", () => {
    it("stores a lowercased search_text field when creating a product", async () => {
      mockSend.mockResolvedValue({});

      const product = makeProduct({
        title: "Fields of the World (FTW)",
        description: "A Global BENCHMARK Dataset",
      });

      await table.create(product);

      const putCommand = mockSend.mock.calls[0][0];
      const item = putCommand.input.Item;
      expect(item.search_text).toBeDefined();
      expect(item.search_text).toBe(item.search_text.toLowerCase());
      expect(item.search_text).toContain("ftw");
      expect(item.search_text).toContain("fields of the world");
      expect(item.search_text).toContain("kerner-lab");
      expect(item.search_text).toContain("fields-of-the-world");
    });
  });

  describe("buildSearchText via update", () => {
    it("stores a lowercased search_text field when updating a product", async () => {
      mockSend.mockResolvedValue({ Attributes: makeProduct() });

      const product = makeProduct({
        title: "Fields of the World (FTW)",
        description: "UPPERCASE DESCRIPTION",
      });

      await table.update(product);

      const updateCommand = mockSend.mock.calls[0][0];
      const values = updateCommand.input.ExpressionAttributeValues;
      expect(values[":search_text"]).toBeDefined();
      expect(values[":search_text"]).toBe(values[":search_text"].toLowerCase());
      expect(values[":search_text"]).toContain("ftw");
      expect(values[":search_text"]).toContain("uppercase description");
    });
  });

  describe("listPublic search filtering", () => {
    it("queries against the search_text field with lowercased input", async () => {
      mockSend.mockResolvedValue({ Items: [], LastEvaluatedKey: undefined });

      await table.listPublic(20, undefined, { search: "FTW" });

      const queryCommand = mockSend.mock.calls[0][0];
      const input = queryCommand.input;
      expect(input.FilterExpression).toContain("search_text");
      expect(input.ExpressionAttributeValues[":search"]).toBe("ftw");
    });

    it("finds products when search term differs in case from title", async () => {
      // Simulate DynamoDB returning a product that has search_text populated
      const product = makeProduct({
        title: "Fields of the World (FTW)",
      });
      const productWithSearchText = {
        ...product,
        search_text:
          "fields of the world (ftw) a global benchmark dataset for field boundary delineation kerner-lab fields-of-the-world",
      };

      mockSend.mockResolvedValue({
        Items: [productWithSearchText],
        LastEvaluatedKey: undefined,
      });

      const result = await table.listPublic(20, undefined, { search: "ftw" });
      expect(result.products).toHaveLength(1);
      expect(result.products[0].title).toBe("Fields of the World (FTW)");
    });
  });
});

describe("ProductsTable.listProductsByConnectionId", () => {
  const mirroring = (connectionId: string) =>
    makeProduct({
      metadata: {
        tags: [],
        primary_mirror: "m",
        mirrors: { m: { connection_id: connectionId } },
      },
    } as unknown as Partial<Product>);

  it("shares one scan across every caller in a request", async () => {
    // The connection detail page renders three components that each ask which
    // products use the connection -- the usage table, the delete button and the
    // blocked-reason note. The scan is a full paginated table scan, so this is
    // only affordable because BaseTable.cachedSend routes reads through the
    // request-scoped memoizer; the AWS SDK does not use fetch(), so Next's own
    // dedup would not cover it. Without that, one page load is three scans.
    const mockSend = jest.fn().mockResolvedValue({
      Items: [mirroring("conn-1")],
      LastEvaluatedKey: undefined,
    });
    const table = new ProductsTable({
      client: { send: mockSend } as unknown as DynamoDBDocumentClient,
      memoizedRead: createMemoizedRead(fakeReactCache),
    });

    const [a, b, c] = await Promise.all([
      table.listProductsByConnectionId("conn-1"),
      table.listProductsByConnectionId("conn-1"),
      table.listProductsByConnectionId("conn-1"),
    ]);

    expect(mockSend).toHaveBeenCalledTimes(1);
    expect(a).toHaveLength(1);
    expect(b).toHaveLength(1);
    expect(c).toHaveLength(1);
  });

  it("still dedupes callers that arrive one after another", async () => {
    // The three call sites sit behind separate <Suspense> boundaries, so they
    // resolve sequentially as often as concurrently.
    const mockSend = jest.fn().mockResolvedValue({
      Items: [mirroring("conn-1")],
      LastEvaluatedKey: undefined,
    });
    const table = new ProductsTable({
      client: { send: mockSend } as unknown as DynamoDBDocumentClient,
      memoizedRead: createMemoizedRead(fakeReactCache),
    });

    await table.listProductsByConnectionId("conn-1");
    await table.listProductsByConnectionId("conn-1");

    expect(mockSend).toHaveBeenCalledTimes(1);
  });

  it("keeps a different connection's lookup separate", async () => {
    const mockSend = jest.fn().mockResolvedValue({
      Items: [mirroring("conn-1")],
      LastEvaluatedKey: undefined,
    });
    const table = new ProductsTable({
      client: { send: mockSend } as unknown as DynamoDBDocumentClient,
      memoizedRead: createMemoizedRead(fakeReactCache),
    });

    // Same scan input either way -- the filtering is app-side -- so one query
    // serves both, and only the match differs.
    expect(await table.listProductsByConnectionId("conn-1")).toHaveLength(1);
    expect(await table.listProductsByConnectionId("conn-2")).toHaveLength(0);
    expect(mockSend).toHaveBeenCalledTimes(1);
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

  let mockSend: jest.Mock;
  let table: InstanceType<typeof ProductsTable>;

  beforeEach(() => {
    mockSend = jest.fn();
    table = new ProductsTable({
      client: { send: mockSend } as unknown as DynamoDBDocumentClient,
    });
  });

  it("attaches only the public view to a fetched product", async () => {
    mockSend.mockResolvedValue({ Item: makeProduct() });
    (accountsTable.fetchById as jest.Mock).mockResolvedValueOnce(account);
    expect(
      (await table.fetchById("kerner-lab", "fields-of-the-world"))?.account,
    ).toEqual(expected);
  });

  it("attaches only the public view to listed products", async () => {
    (accountsTable.fetchManyByIds as jest.Mock).mockResolvedValueOnce([
      account,
    ]);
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
    mockSend.mockResolvedValue({ Item: makeProduct() });
    (accountsTable.fetchById as jest.Mock).mockResolvedValueOnce(null);
    expect(
      await table.fetchById("kerner-lab", "fields-of-the-world"),
    ).toBeNull();
  });

  it("keeps a full account from passing as a public one", () => {
    // @ts-expect-error a full account carries emails, flags and its Ory identity
    const leak: PublicAccount = account;
    expect(leak).toBe(account);
  });
});

describe("setTagsItem", () => {
  const table = new ProductsTable({ client: {} as DynamoDBDocumentClient });

  it("applies only while the product's tags are still as read", () => {
    expect(
      table.setTagsItem("a", "p", ["ocean"], ["sea"]).Update
        ?.ConditionExpression,
    ).toBe("metadata.tags = :from");
  });

  it("matches a product saved with no tags, which may have no tags attribute", () => {
    expect(
      table.setTagsItem("a", "p", [], ["sst"]).Update?.ConditionExpression,
    ).toBe("attribute_not_exists(metadata.tags) OR metadata.tags = :from");
  });
});
