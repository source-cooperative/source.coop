/** @jest-environment node */
import { Account, AccountType } from "@/types";
import {
  accountsTable,
  dataConnectionsTable,
  membershipsTable,
  productsTable,
} from "@/lib/clients/database";
import { isAdmin } from "@/lib/api/authz";
import { getAccount, planRename, renameAccount } from "./accounts";

jest.mock("@/lib/clients/database", () => ({
  accountsTable: {
    fetchById: jest.fn(),
    listByOwner: jest.fn(),
    transact: jest.fn(),
    renameItems: jest.fn(() => ["rename-old", "rename-new"]),
  },
  productsTable: {
    listByAccountAll: jest.fn(),
    moveItems: jest.fn((p, to) => [`put ${to}/${p.product_id}`, `delete ${p.product_id}`]),
  },
  membershipsTable: {
    listByAccount: jest.fn(),
    moveItem: jest.fn((id) => `membership ${id}`),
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

function given(account: Account | null, { products = 1, serviceAccounts = 0 } = {}) {
  (accountsTable.fetchById as jest.Mock).mockResolvedValue(account);
  (accountsTable.listByOwner as jest.Mock).mockResolvedValue(Array(serviceAccounts).fill({}));
  (productsTable.listByAccountAll as jest.Mock).mockResolvedValue(
    Array.from({ length: products }, (_, i) => ({ product_id: `p${i}` }))
  );
  (membershipsTable.listByAccount as jest.Mock).mockResolvedValue([{ membership_id: "m1" }]);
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

const rename = (to = "taylor-geospatial") =>
  renameAccount(SESSION, "tge-labs", { new_account_id: to });

describe("renameAccount", () => {
  it("creates the new account, then moves products, memberships and owned connections", async () => {
    given(org());
    const result = await rename();
    expect(result).toMatchObject({ ok: true, value: { account_id: "taylor-geospatial" } });
    expect(writes()).toEqual([
      ["rename-old", "rename-new"],
      [
        "put taylor-geospatial/p0",
        "delete p0",
        "membership m1",
        "connection tge-labs--s3",
      ],
    ]);
  });

  it("is only for admins", async () => {
    (isAdmin as jest.Mock).mockReturnValue(false);
    given(org());
    expect(await rename()).toMatchObject({ ok: false, error: "forbidden" });
    expect(transact).not.toHaveBeenCalled();
  });

  it("refuses a person's account", async () => {
    given(org({ type: AccountType.INDIVIDUAL }));
    expect(await rename()).toMatchObject({ ok: false, error: "conflict" });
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

  it("refuses an account already renamed to another ID", async () => {
    given(org({ archived: { reason: "renamed", redirect_to: "elsewhere" } }));
    expect(await rename()).toMatchObject({ ok: false, error: "conflict" });
  });

  it("moves many products in batches that never split a product's put and delete", async () => {
    given(org(), { products: 60 });
    await rename();
    const batches = writes().slice(1);
    expect(batches.map((b) => b.length)).toEqual([100, 22]);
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
      value: { products: 3, memberships: 1, data_connections: 1, blocked: undefined },
    });
  });

  it("says when the account was already renamed", async () => {
    given(org({ archived: { reason: "renamed", redirect_to: "taylor-geospatial" } }));
    expect(await planRename(SESSION, "tge-labs")).toMatchObject({
      value: { blocked: expect.stringContaining("taylor-geospatial") },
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
