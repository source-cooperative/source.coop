/** @jest-environment node */
import { readdirSync, readFileSync } from "fs";
import { join } from "path";
import { getPageSession } from "@/lib/api/utils";
import { accountsTable, productsTable } from "@/lib/clients";
import { AccountFlags, AccountType, type UserSession } from "@/types";
import {
  findEditableAccount,
  findEditableProduct,
  requireAdmin,
  requireEditableAccount,
  requireEditableProduct,
} from "./page-guards";

jest.mock("@/lib/api/utils", () => ({ getPageSession: jest.fn() }));
jest.mock("@/lib/clients", () => ({
  accountsTable: { fetchById: jest.fn() },
  productsTable: { fetchById: jest.fn() },
}));
jest.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("notFound");
  },
}));

const person = (account_id: string, flags: AccountFlags[] = []) =>
  ({
    identity_id: account_id,
    account: { account_id, type: AccountType.INDIVIDUAL, disabled: false, flags },
    memberships: [],
  }) as unknown as UserSession;
const as = (session: UserSession | null) =>
  (getPageSession as jest.Mock).mockResolvedValue(session);

const alice = person("alice").account;
const product = { account_id: "alice", product_id: "rivers", visibility: "restricted", account: alice };

beforeEach(() => {
  (accountsTable.fetchById as jest.Mock).mockResolvedValue(alice);
  (productsTable.fetchById as jest.Mock).mockResolvedValue(product);
});

describe.each([
  ["someone signed out", null],
  ["another person", person("mallory")],
])("%s", (_who, session) => {
  beforeEach(() => as(session));
  it("gets no account, product or admin page", async () => {
    await expect(requireEditableAccount("alice")).rejects.toThrow("notFound");
    await expect(requireEditableProduct("alice", "rivers")).rejects.toThrow("notFound");
    await expect(requireAdmin()).rejects.toThrow("notFound");
    expect(await findEditableAccount("alice")).toBeNull();
    expect(await findEditableProduct("alice", "rivers")).toBeNull();
  });
});

it("the owner gets their account and product, but no admin page", async () => {
  as(person("alice"));
  expect(await requireEditableAccount("alice")).toBe(alice);
  expect(await requireEditableProduct("alice", "rivers")).toBe(product);
  await expect(requireAdmin()).rejects.toThrow("notFound");
});

it("an admin gets all three", async () => {
  const admin = person("root", [AccountFlags.ADMIN]);
  as(admin);
  expect(await requireEditableAccount("alice")).toBe(alice);
  expect(await requireEditableProduct("alice", "rivers")).toBe(product);
  expect(await requireAdmin()).toBe(admin);
});

// Layouts aren't an auth boundary, so a page that reads a record asks for itself.
const APP = join(process.cwd(), "src/app/(app)");
const pages = ["admin", "edit"].flatMap((dir) =>
  readdirSync(join(APP, dir), { recursive: true })
    .map(String)
    .filter((file) => file.endsWith("page.tsx"))
    .map((file) => join(dir, file))
);
it.each(pages)("%s checks the visitor before reading a record", (page) => {
  const source = readFileSync(join(APP, page), "utf8");
  const body = source.slice(source.indexOf("export default"));
  if (!/Table\.|searchUsers|list[A-Z]\w*\(/.test(body)) return;
  expect(body).toMatch(
    /requireAdmin|requireEditable|isAdmin\(|isAuthorized\(|canManageAccount\w*\(|listServiceAccounts\(|managedServiceAccount\(|listAllDataConnections\(/
  );
});
