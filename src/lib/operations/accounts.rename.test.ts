/** @jest-environment node */
import { Account, AccountType } from "@/types";
import {
  accountsTable,
  dataConnectionsTable,
  membershipsTable,
  productsTable,
} from "@/lib/clients/database";
import { isAdmin } from "@/lib/api/authz";
import { getAccount, planRename, renameAccount, renamedTo, updateAccount } from "./accounts";

jest.mock("@/lib/clients/database", () => ({
  accountsTable: {
    fetchById: jest.fn(),
    listByOwner: jest.fn(),
    fetchManyByIds: jest.fn(),
    transact: jest.fn(),
    renameItems: jest.fn(() => ["rename-old", "rename-new"]),
    redirectItem: jest.fn((id, _from, to) => `redirect ${id} to ${to}`),
    deleteRenamedItem: jest.fn((id) => `delete ${id}`),
  },
  productsTable: {
    listByAccountAll: jest.fn(),
    moveItems: jest.fn((p, to) => [`put ${to}/${p.product_id}`, `delete ${p.product_id}`]),
  },
  membershipsTable: {
    listByAccount: jest.fn(),
    listByUser: jest.fn(),
    moveItem: jest.fn((id, _from, _to, side = "membership_account_id") => `${side} ${id}`),
  },
  dataConnectionsTable: {
    listAll: jest.fn(),
    ownerItem: jest.fn((id) => `connection ${id}`),
  },
  serviceAccountKeysTable: {},
}));
jest.mock("@/lib/accounts/service-accounts", () => ({ managedServiceAccount: jest.fn() }));
jest.mock("@/lib/api/authz", () => ({ isAuthorized: jest.fn(() => true), isAdmin: jest.fn() }));
jest.mock("@/lib/api/user-lookup", () => ({ searchUsers: jest.fn() }));
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));

const SESSION = { identity_id: "x", account: { account_id: "admin" } } as never;

const org = (overrides: Record<string, unknown> = {}) =>
  ({
    account_id: "tge-labs",
    name: "TGE Labs",
    type: AccountType.ORGANIZATION,
    disabled: false,
    flags: [],
    metadata_public: {},
    ...overrides,
  }) as unknown as Account;

const transact = accountsTable.transact as jest.Mock;
const writes = () => transact.mock.calls.map((c) => c[0]);

function given(
  account: Account | null,
  { products = 1, serviceAccounts = 0, roles = [] as string[] } = {}
) {
  (accountsTable.fetchById as jest.Mock).mockResolvedValue(account);
  (accountsTable.fetchManyByIds as jest.Mock).mockResolvedValue([]);
  (accountsTable.listByOwner as jest.Mock).mockResolvedValue(Array(serviceAccounts).fill({}));
  (productsTable.listByAccountAll as jest.Mock).mockResolvedValue(
    Array.from({ length: products }, (_, i) => ({ product_id: `p${i}` }))
  );
  (membershipsTable.listByAccount as jest.Mock).mockResolvedValue([{ membership_id: "m1" }]);
  (membershipsTable.listByUser as jest.Mock).mockResolvedValue(
    roles.map((membership_id) => ({ membership_id }))
  );
  (dataConnectionsTable.listAll as jest.Mock).mockResolvedValue([
    { data_connection_id: "tge-labs--s3", owner: "tge-labs" },
    { data_connection_id: "shared", owner: undefined },
  ]);
}

beforeEach(() => {
  jest.clearAllMocks();
  (isAdmin as jest.Mock).mockReturnValue(true);
  transact.mockResolvedValue(true);
});

const rename = (to = "taylor-geospatial", keep_redirect = false) =>
  renameAccount(SESSION, "tge-labs", { new_account_id: to, keep_redirect });

/** A product whose objects are under `tge-labs/`, as on a shared connection. */
const underOldId = {
  product_id: "climate",
  metadata: { mirrors: { shared: { prefix: "tge-labs/climate/" } } },
};

describe("renameAccount", () => {
  it("refuses to free an old ID that a product keeps objects under", async () => {
    given(org());
    (productsTable.listByAccountAll as jest.Mock).mockResolvedValue([underOldId]);
    expect(await rename()).toMatchObject({
      ok: false,
      error: "conflict",
      fieldErrors: { keep_redirect: expect.any(Array) },
    });
    expect(transact).not.toHaveBeenCalled();
    expect(await rename("taylor-geospatial", true)).toMatchObject({ ok: true });
  });

  it("frees an old ID whose products keep objects elsewhere", async () => {
    given(org());
    (productsTable.listByAccountAll as jest.Mock).mockResolvedValue([
      { product_id: "p0", metadata: { mirrors: { own: { prefix: "climate/" } } } },
    ]);
    expect(await rename()).toMatchObject({ ok: true });
  });

  it("creates the new account, then moves products, memberships and owned connections", async () => {
    given(org());
    const result = await rename();
    expect(result).toMatchObject({ ok: true, value: { account_id: "taylor-geospatial" } });
    expect(writes()).toEqual([
      ["rename-old", "rename-new"],
      [
        "put taylor-geospatial/p0",
        "delete p0",
        "membership_account_id m1",
        "connection tge-labs--s3",
        "delete tge-labs",
      ],
    ]);
  });

  it("keeps the old ID as a redirect when asked", async () => {
    given(org());
    expect(await rename("taylor-geospatial", true)).toMatchObject({
      ok: true,
      value: { renamed_from: ["tge-labs"] },
    });
    expect(accountsTable.renameItems).toHaveBeenCalledWith(
      expect.anything(),
      "taylor-geospatial",
      "admin",
      ["tge-labs"]
    );
    expect(writes()[1]).not.toContain("delete tge-labs");
  });

  it("points old IDs that redirected here at the new ID, skipping any already moved", async () => {
    given(org({ renamed_from: ["tge", "tg-labs", "reclaimed"] }));
    (accountsTable.fetchManyByIds as jest.Mock).mockResolvedValue([
      { account_id: "tge", archived: { redirect_to: "tge-labs" } },
      { account_id: "tg-labs", archived: { redirect_to: "taylor-geospatial" } },
      { account_id: "reclaimed" },
    ]);
    const result = await rename("taylor-geospatial", true);
    expect(writes()[1]).toContain("redirect tge to taylor-geospatial");
    expect(writes()[1].filter((w: string) => w.startsWith("redirect"))).toHaveLength(1);
    expect(result).toMatchObject({
      value: { renamed_from: ["tge", "tg-labs", "reclaimed", "tge-labs"] },
    });
  });

  it("is only for admins", async () => {
    (isAdmin as jest.Mock).mockReturnValue(false);
    given(org());
    expect(await rename()).toMatchObject({ ok: false, error: "forbidden" });
    expect(transact).not.toHaveBeenCalled();
  });

  it("renames a person, moving their roles in organizations and products", async () => {
    given(org({ account_id: "ada", type: AccountType.INDIVIDUAL, identity_id: "ory-1" }), {
      roles: ["r1", "r2"],
    });
    expect(await renameAccount(SESSION, "ada", { new_account_id: "ada-l" })).toMatchObject({
      ok: true,
      value: { account_id: "ada-l", identity_id: "ory-1" },
    });
    expect(writes()[1]).toEqual(
      expect.arrayContaining(["account_id r1", "account_id r2", "membership_account_id m1"])
    );
  });

  it("refuses a service account", async () => {
    given(org({ account_id: "acme--bot", type: AccountType.SERVICE }));
    expect(await renameAccount(SESSION, "acme--bot", { new_account_id: "bot" })).toMatchObject({
      ok: false,
      error: "conflict",
    });
    expect(transact).not.toHaveBeenCalled();
  });

  it("refuses an account that owns service accounts", async () => {
    given(org(), { serviceAccounts: 2 });
    expect(await rename()).toMatchObject({
      ok: false,
      error: "conflict",
      message: expect.stringContaining("2 service accounts"),
    });
    expect(transact).not.toHaveBeenCalled();
  });

  it("refuses an invalid or unchanged ID", async () => {
    given(org());
    expect(await rename("Bad--ID")).toMatchObject({ ok: false, error: "invalid" });
    expect(await rename("tge-labs")).toMatchObject({ ok: false, error: "invalid" });
  });

  it("refuses a taken ID and moves nothing", async () => {
    given(org());
    transact.mockResolvedValueOnce(false);
    expect(await rename()).toMatchObject({
      ok: false,
      error: "conflict",
      fieldErrors: { new_account_id: [expect.any(String)] },
    });
    expect(transact).toHaveBeenCalledTimes(1);
  });

  it("finishes a rename that stopped part way when run again", async () => {
    given(org({ archived: { reason: "renamed", redirect_to: "taylor-geospatial" } }));
    expect(await rename()).toMatchObject({ ok: true });
    expect(accountsTable.renameItems).not.toHaveBeenCalled();
    expect(writes()[0][0]).toBe("put taylor-geospatial/p0");
  });

  it("moves both sides of a person's membership in their own product in one write", async () => {
    given(org({ account_id: "ada", type: AccountType.INDIVIDUAL }), { roles: ["m1", "r2"] });
    await renameAccount(SESSION, "ada", { new_account_id: "ada-l" });
    expect(writes()[1]).toEqual(
      expect.arrayContaining([["membership_account_id", "account_id"] + " m1", "account_id r2"])
    );
    expect(writes()[1].filter((w: string) => w.endsWith(" m1"))).toHaveLength(1);
  });

  it("takes back an old ID that redirects here, which stops being a redirect", async () => {
    given(org({ renamed_from: ["taylor-geospatial", "tge"] }));
    const old = [
      { account_id: "taylor-geospatial", archived: { redirect_to: "tge-labs" } },
      { account_id: "tge", archived: { redirect_to: "tge-labs" } },
    ];
    (accountsTable.fetchManyByIds as jest.Mock).mockImplementation(async (ids: string[]) =>
      old.filter((a) => ids.includes(a.account_id))
    );
    expect(await rename("taylor-geospatial", true)).toMatchObject({
      ok: true,
      value: { account_id: "taylor-geospatial", renamed_from: ["tge", "tge-labs"] },
    });
    expect(accountsTable.renameItems).toHaveBeenCalledWith(
      expect.anything(),
      "taylor-geospatial",
      "admin",
      ["tge", "tge-labs"]
    );
    expect(writes()[1].filter((w: string) => w.startsWith("redirect"))).toEqual([
      "redirect tge to taylor-geospatial",
    ]);
  });

  it("refuses to finish a rename with a different keep_redirect than it started with", async () => {
    given(org({ archived: { reason: "renamed", redirect_to: "taylor-geospatial" } }));
    expect(await rename("taylor-geospatial", true)).toMatchObject({
      ok: false,
      error: "conflict",
    });
    expect(transact).not.toHaveBeenCalled();
  });

  it("refuses an account already renamed to another ID", async () => {
    given(org({ archived: { reason: "renamed", redirect_to: "elsewhere" } }));
    expect(await rename()).toMatchObject({ ok: false, error: "conflict" });
  });

  it("moves many products in batches that never split a product's put and delete", async () => {
    given(org(), { products: 60 });
    await rename();
    const batches = writes().slice(1);
    expect(batches.map((b) => b.length)).toEqual([100, 23]);
    expect(batches[0].at(-1)).toBe("delete p49");
  });

  it("says to run it again when a batch is refused", async () => {
    given(org(), { products: 60 });
    transact.mockResolvedValueOnce(true).mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    expect(await rename()).toMatchObject({
      ok: false,
      error: "conflict",
      message: expect.stringContaining("again"),
    });
  });
});

describe("planRename", () => {
  it("counts what would move", async () => {
    given(org(), { products: 3 });
    expect(await planRename(SESSION, "tge-labs")).toEqual({
      ok: true,
      value: {
        products: 3,
        memberships: 1,
        data_connections: 1,
        blocked: undefined,
        keep_required: false,
      },
    });
  });

  it("requires the redirect when a product keeps objects under the old ID", async () => {
    given(org());
    (productsTable.listByAccountAll as jest.Mock).mockResolvedValue([underOldId]);
    expect(await planRename(SESSION, "tge-labs")).toMatchObject({
      value: { keep_required: true },
    });
  });

  it("counts a person's own roles with the memberships", async () => {
    given(org({ type: AccountType.INDIVIDUAL }), { roles: ["r1"] });
    expect(await planRename(SESSION, "tge-labs")).toMatchObject({
      value: { memberships: 2 },
    });
  });
});

describe("renamedTo", () => {
  it("names the new ID of a renamed account only", async () => {
    given(org({ archived: { reason: "renamed", redirect_to: "taylor-geospatial" } }));
    expect(await renamedTo("tge-labs")).toBe("taylor-geospatial");
    given(org({ archived: { reason: "suspended", redirect_to: "taylor-geospatial" } }));
    expect(await renamedTo("tge-labs")).toBeUndefined();
  });
});

describe("updateAccount of a renamed account's old ID", () => {
  it("is not found", async () => {
    given(org({ archived: { reason: "renamed", redirect_to: "taylor-geospatial" } }));
    expect(await updateAccount(SESSION, "tge-labs", { name: "X" })).toMatchObject({
      error: "not_found",
    });
  });
});

describe("getAccount of a renamed account's old ID", () => {
  const renamed = org({ archived: { reason: "renamed", redirect_to: "taylor-geospatial" } });

  it("is not found, so the API redirects", async () => {
    (isAdmin as jest.Mock).mockReturnValue(false);
    given(renamed);
    expect(await getAccount(null, "tge-labs")).toMatchObject({ ok: false, error: "not_found" });
  });

  it("is found by an admin", async () => {
    given(renamed);
    expect(await getAccount(SESSION, "tge-labs")).toMatchObject({ ok: true });
  });
});
