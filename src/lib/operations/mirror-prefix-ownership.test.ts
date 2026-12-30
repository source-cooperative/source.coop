/** @jest-environment node */
// Someone who owns a product but doesn't manage the data connection it is
// stored on may not alter the product's prefix there, by any operation. The
// permission code is the real one; only the tables are faked.
import {
  Account,
  AccountFlags,
  AccountType,
  DataConnection,
  Membership,
  MembershipRole,
  MembershipState,
  Product,
  UserSession,
} from "@/types";
import {
  accountsTable,
  dataConnectionsTable,
  productsTable,
} from "@/lib/clients/database";
import { updateDataConnection } from "./data-connections";
import { addMirror, removeMirror, updateMirror } from "./mirrors";
import { createProduct, updateProduct } from "./products";

jest.mock("@/lib/clients/database", () => ({
  accountsTable: { fetchById: jest.fn() },
  dataConnectionsTable: { fetchById: jest.fn(), update: jest.fn() },
  membershipsTable: {},
  productsTable: { create: jest.fn(), fetchById: jest.fn(), update: jest.fn() },
  tagsTable: {},
}));
jest.mock("@/lib/actions/proxy-credentials", () => ({ getProxyCredentials: jest.fn() }));
jest.mock("@/lib/clients/storage", () => ({ getStorageClient: jest.fn() }));
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));

const account = (account_id: string, type: AccountType, ...flags: AccountFlags[]) =>
  ({ account_id, type, flags, disabled: false }) as unknown as Account;

const { INDIVIDUAL, ORGANIZATION } = AccountType;
const ACCOUNTS: Record<string, Account> = Object.fromEntries(
  [
    account("alice", INDIVIDUAL, AccountFlags.CREATE_REPOSITORIES),
    account("bob", INDIVIDUAL),
    account("admin", INDIVIDUAL, AccountFlags.ADMIN),
    // Only an account with this flag may manage connections of its own.
    account("acme", ORGANIZATION, AccountFlags.CREATE_DATA_CONNECTIONS),
    account("unflagged", ORGANIZATION),
  ].map((a) => [a.account_id, a])
);

const connection = (data_connection_id: string, owner?: string) =>
  ({
    data_connection_id,
    name: data_connection_id,
    owner,
    read_only: false,
    allowed_visibilities: ["public"],
    prefix_template: "{{repository.account_id}}/{{repository.repository_id}}/",
  }) as unknown as DataConnection;

const SOURCE_MANAGED = "source-managed";
const CONNECTIONS: Record<string, DataConnection> = {
  [SOURCE_MANAGED]: connection(SOURCE_MANAGED),
  "acme--own": connection("acme--own", "acme"),
  "unflagged--own": connection("unflagged--own", "unflagged"),
};

const as = (account_id: string, membership?: Partial<Membership>) =>
  ({
    identity_id: account_id,
    account: ACCOUNTS[account_id],
    memberships: membership
      ? [{ state: MembershipState.Member, ...membership } as Membership]
      : [],
  }) as UserSession;

const memberOf = (membership_account_id: string, role: MembershipRole, product_id?: string) =>
  as("bob", { membership_account_id, role, product_id });

const { Owners, Maintainers, WriteData } = MembershipRole;
const PREFIX = "set/by/connection-owner/";

/** The product as stored, which the faked table reads and writes. */
let stored: Product | null;

const store = (account_id: string, connection_id: string) => {
  stored = {
    account_id,
    product_id: "prod",
    title: "Title",
    description: "",
    visibility: "public",
    disabled: false,
    featured: 0,
    created_at: "t0",
    updated_at: "t0",
    account: ACCOUNTS[account_id],
    metadata: {
      primary_mirror: connection_id,
      mirrors: { [connection_id]: { connection_id, prefix: PREFIX, is_primary: true } },
    },
  } as unknown as Product;
};

const storedPrefix = (connection_id: string) =>
  stored?.metadata.mirrors[connection_id].prefix;

beforeEach(() => {
  jest.resetAllMocks();
  (accountsTable.fetchById as jest.Mock).mockImplementation(async (id) => ACCOUNTS[id] ?? null);
  (dataConnectionsTable.fetchById as jest.Mock).mockImplementation(
    async (id) => CONNECTIONS[id] ?? null
  );
  (productsTable.fetchById as jest.Mock).mockImplementation(async () => structuredClone(stored));
  (productsTable.create as jest.Mock).mockImplementation(async (p) => (stored = p));
  // As the real table does: a write naming the version it read lands only on that version.
  (productsTable.update as jest.Mock).mockImplementation(async (p, opts) => {
    if (opts?.expectedUpdatedAt && opts.expectedUpdatedAt !== stored?.updated_at) {
      throw Object.assign(new Error("stale"), { name: "ConditionalCheckFailedException" });
    }
    return (stored = { ...p, updated_at: `${p.updated_at}+` });
  });
});

describe("updateMirror", () => {
  test.each<[string, UserSession | null, string, string]>([
    ["an individual, on Source-managed storage", as("alice"), "alice", SOURCE_MANAGED],
    ["an organization's owner, on Source-managed storage", memberOf("acme", Owners), "acme", SOURCE_MANAGED],
    ["an organization's maintainer, on Source-managed storage", memberOf("acme", Maintainers), "acme", SOURCE_MANAGED],
    ["an owner of only the product, on its organization's connection", memberOf("acme", Owners, "prod"), "acme", "acme--own"],
    ["a member who may only write data, on its organization's connection", memberOf("acme", WriteData), "acme", "acme--own"],
    ["an organization's owner, on another account's connection", memberOf("unflagged", Owners), "unflagged", "acme--own"],
    ["an organization's owner, when the organization may not manage connections", memberOf("unflagged", Owners), "unflagged", "unflagged--own"],
    ["nobody signed in", null, "alice", SOURCE_MANAGED],
  ])("refuses a prefix from %s", async (_who, session, account_id, connection_id) => {
    store(account_id, connection_id);
    for (const body of [{ prefix: "mine/" }, { prefix: "" }, { prefix: "mine/", is_primary: true }]) {
      expect(
        await updateMirror(session, account_id, "prod", connection_id, body)
      ).toMatchObject({ ok: false, error: session ? "forbidden" : "unauthenticated" });
    }
    expect(productsTable.update).not.toHaveBeenCalled();
  });

  test.each<[string, UserSession, string]>([
    ["an owner of the account that owns the connection", memberOf("acme", Owners), "acme--own"],
    ["a maintainer of the account that owns the connection", memberOf("acme", Maintainers), "acme--own"],
    ["an admin, on Source-managed storage", as("admin"), SOURCE_MANAGED],
  ])("takes a prefix from %s", async (_who, session, connection_id) => {
    store("acme", connection_id);
    expect(
      await updateMirror(session, "acme", "prod", connection_id, { prefix: "new/" })
    ).toMatchObject({ ok: true });
    expect(storedPrefix(connection_id)).toBe("new/");
  });
});

describe("other operations open to a product's owner", () => {
  const alice = as("alice");
  const mirrors = {
    [SOURCE_MANAGED]: { connection_id: SOURCE_MANAGED, prefix: "mine/", is_primary: true },
  };
  const smuggled = { prefix: "mine/", mirrors, metadata: { primary_mirror: SOURCE_MANAGED, mirrors } };

  test("editing the product ignores a prefix in the body", async () => {
    store("alice", SOURCE_MANAGED);
    expect(
      await updateProduct(alice, "alice", "prod", { title: "New", ...smuggled })
    ).toMatchObject({ ok: true, value: { title: "New" } });
    expect(storedPrefix(SOURCE_MANAGED)).toBe(PREFIX);
  });

  test("a save that races a prefix change doesn't put the old prefix back", async () => {
    store("alice", SOURCE_MANAGED);
    const read = structuredClone(stored);
    // The admin's change lands between the save's read and its write.
    (productsTable.fetchById as jest.Mock).mockImplementationOnce(async () => {
      await updateMirror(as("admin"), "alice", "prod", SOURCE_MANAGED, { prefix: "moved/" });
      return read;
    });
    expect(await updateProduct(alice, "alice", "prod", { title: "New" })).toMatchObject({
      ok: false,
      error: "conflict",
    });
    expect(storedPrefix(SOURCE_MANAGED)).toBe("moved/");
  });

  test("creating a product takes the prefix from the connection's template", async () => {
    stored = null;
    expect(
      await createProduct(alice, {
        account_id: "alice",
        product_id: "prod",
        title: "Title",
        visibility: "public",
        data_connection_id: SOURCE_MANAGED,
        ...smuggled,
      })
    ).toMatchObject({ ok: true });
    expect(storedPrefix(SOURCE_MANAGED)).toBe("alice/prod/");
  });

  test("a mirror can't be removed and added again to reset its prefix", async () => {
    store("alice", SOURCE_MANAGED);
    expect(await removeMirror(alice, "alice", "prod", SOURCE_MANAGED)).toMatchObject({ ok: false });
    expect(
      await addMirror(alice, "alice", "prod", { connection_id: SOURCE_MANAGED, prefix: "mine/" })
    ).toMatchObject({ ok: false });
    expect(storedPrefix(SOURCE_MANAGED)).toBe(PREFIX);
  });

  test("the connection's own template and owner are out of reach", async () => {
    expect(
      await updateDataConnection(alice, SOURCE_MANAGED, { prefix_template: "mine/", owner: "alice" })
    ).toMatchObject({ ok: false, error: "forbidden" });
    expect(dataConnectionsTable.update).not.toHaveBeenCalled();
  });
});
