/** @jest-environment node */
import { productsTable } from "@/lib/clients/database";
import { isAdmin } from "@/lib/api/authz";
import { listFeatured, orderFeatured } from "./products";

jest.mock("@/lib/clients/database", () => ({
  productsTable: {
    listFeatured: jest.fn(),
    fetchById: jest.fn(),
    transact: jest.fn(),
    attachAccounts: jest.fn(async (products) => products),
    featuredItem: jest.fn((a, p, featured) => `${a}/${p}=${featured}`),
  },
}));
jest.mock("@/lib/api/authz", () => ({ isAdmin: jest.fn(), isAuthorized: jest.fn() }));
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));

const SESSION = { identity_id: "x", account: { account_id: "admin" } } as never;
const product = (id: string, featured = 0) => ({ account_id: "org", product_id: id, featured });
const key = (product_id: string) => ({ account_id: "org", product_id });
const transact = productsTable.transact as jest.Mock;
const writes = () => transact.mock.calls.flatMap(([items]) => items);

beforeEach(() => {
  jest.clearAllMocks();
  (isAdmin as jest.Mock).mockReturnValue(true);
  transact.mockResolvedValue(true);
  (productsTable.listFeatured as jest.Mock).mockResolvedValue([product("a", 2), product("b", 1)]);
  (productsTable.fetchById as jest.Mock).mockImplementation(async (_, id) => product(id));
});

describe("orderFeatured", () => {
  it("numbers the list from the top, unfeatures what was left out, and writes only changes", async () => {
    (productsTable.listFeatured as jest.Mock).mockResolvedValue([
      product("a", 3),
      product("b", 2),
      product("c", 1),
    ]);
    const result = await orderFeatured(SESSION, { items: [key("a"), key("c"), key("d")] });
    expect(writes()).toEqual(["org/c=2", "org/d=1", "org/b=0"]);
    expect(result).toMatchObject({
      ok: true,
      value: {
        items: [
          { product_id: "a", featured: 3 },
          { product_id: "c", featured: 2 },
          { product_id: "d", featured: 1 },
        ],
      },
    });
  });

  it("writes nothing when the order is unchanged", async () => {
    await orderFeatured(SESSION, { items: [key("a"), key("b")] });
    expect(transact).not.toHaveBeenCalled();
  });

  it("refuses a product listed twice", async () => {
    expect(await orderFeatured(SESSION, { items: [key("a"), key("a")] })).toMatchObject({
      ok: false,
      error: "invalid",
    });
  });

  it("refuses a product that doesn't exist", async () => {
    (productsTable.fetchById as jest.Mock).mockResolvedValue(null);
    expect(await orderFeatured(SESSION, { items: [key("a"), key("b"), key("gone")] })).toMatchObject({
      ok: false,
      error: "invalid",
    });
    expect(transact).not.toHaveBeenCalled();
  });

  it("answers a conflict when a write is refused", async () => {
    transact.mockResolvedValue(false);
    expect(await orderFeatured(SESSION, { items: [key("b"), key("a")] })).toMatchObject({
      ok: false,
      error: "conflict",
    });
  });

  it("is for admins only", async () => {
    (isAdmin as jest.Mock).mockReturnValue(false);
    expect(await orderFeatured(SESSION, { items: [] })).toMatchObject({ error: "forbidden" });
    expect(await listFeatured(SESSION)).toMatchObject({ error: "forbidden" });
    expect(await orderFeatured(null, { items: [] })).toMatchObject({ error: "unauthenticated" });
  });
});

describe("listFeatured", () => {
  it("lists every featured product, highest first", async () => {
    expect(await listFeatured(SESSION)).toMatchObject({
      ok: true,
      value: { items: [{ product_id: "a" }, { product_id: "b" }] },
    });
  });
});
