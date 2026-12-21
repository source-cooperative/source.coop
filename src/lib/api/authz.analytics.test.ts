/** Who may do what with an account's analytics product (ADR-024). */
import { isAuthorized } from "./authz";
import {
  AccountFlags,
  AccountType,
  Actions,
  ANALYTICS_PRODUCT_ID,
  Membership,
  MembershipRole,
  MembershipState,
  ProductVisibility,
  ProductWithAccount,
  UserSession,
} from "@/types";

const { Owners, Maintainers, WriteData, ReadData } = MembershipRole;

const session = (
  id: string,
  memberships: Partial<Membership>[] = [],
  account: Record<string, unknown> = {}
) =>
  ({
    identity_id: id,
    account: { account_id: id, type: AccountType.INDIVIDUAL, flags: [], ...account },
    memberships: memberships.map((m) => ({
      account_id: id,
      membership_account_id: "org",
      state: MembershipState.Member,
      ...m,
    })),
  }) as unknown as UserSession;

const product = (overrides: Record<string, unknown> = {}) =>
  ({
    account_id: "org",
    product_id: ANALYTICS_PRODUCT_ID,
    visibility: ProductVisibility.Restricted,
    disabled: false,
    account: { account_id: "org", disabled: false },
    ...overrides,
  }) as unknown as ProductWithAccount;

const on = (product_id: string) => (role: MembershipRole) => session("x", [{ role, product_id }]);
const inOrg = (role: MembershipRole) => session("x", [{ role }]);
const onAnalytics = on(ANALYTICS_PRODUCT_ID);

const READS = [Actions.GetRepository, Actions.ListRepository, Actions.ReadRepositoryData] as const;
const CHANGES = [
  Actions.PutRepository,
  Actions.DeleteRepository,
  Actions.DisableRepository,
  Actions.WriteRepositoryData,
  Actions.CreateRepository,
] as const;

const may = (s: UserSession | null, action: Actions, resource: unknown = product()) =>
  isAuthorized(s, resource as never, action as never);

const admin = session("root", [], { flags: [AccountFlags.ADMIN] });

describe("reading an analytics product", () => {
  test.each([
    ["an owner of the account", inOrg(Owners)],
    ["a maintainer of the account", inOrg(Maintainers)],
    ["a member of the analytics product", onAnalytics(ReadData)],
    ["a service account granted it", session("org--ci", [{ role: ReadData, product_id: ANALYTICS_PRODUCT_ID }], { type: AccountType.SERVICE })],
    ["an admin", admin],
  ])("%s may", (_, s) => {
    for (const action of READS) expect(may(s, action)).toBe(true);
  });

  test.each([
    ["anonymous", null],
    ["a stranger", session("x")],
    ["read_data on the account", inOrg(ReadData)],
    ["write_data on the account", inOrg(WriteData)],
    ["an owner of another of its products", on("other")(Owners)],
    ["an owner of another account", session("x", [{ role: Owners, membership_account_id: "org2" }])],
    ["an invitation not yet accepted", session("x", [{ role: Owners, state: MembershipState.Invited }])],
    ["a revoked member of the product", session("x", [{ role: ReadData, product_id: ANALYTICS_PRODUCT_ID, state: MembershipState.Revoked }])],
    ["a disabled owner", session("x", [{ role: Owners }], { disabled: true })],
  ])("%s may not, whatever its visibility", (_, s) => {
    for (const visibility of Object.values(ProductVisibility)) {
      for (const action of READS) expect(may(s, action, product({ visibility }))).toBe(false);
    }
  });

  test("a person reads their own account's", () => {
    const own = product({ account_id: "alice", account: { account_id: "alice", disabled: false } });
    for (const action of READS) expect(may(session("alice"), action, own)).toBe(true);
    for (const action of CHANGES) expect(may(session("alice"), action, own)).toBe(false);
  });

  test("a deactivated one is left to the account's owners and maintainers", () => {
    const disabled = product({ disabled: true });
    expect(may(onAnalytics(ReadData), Actions.ReadRepositoryData, disabled)).toBe(false);
    expect(may(inOrg(Owners), Actions.ReadRepositoryData, disabled)).toBe(true);
  });
});

test("no member changes an analytics product", () => {
  for (const s of [inOrg(Owners), inOrg(Maintainers), onAnalytics(Owners), inOrg(WriteData)]) {
    for (const action of CHANGES) expect(may(s, action)).toBe(false);
  }
  expect(may(admin, Actions.DeleteRepository)).toBe(true);
});

describe("its memberships", () => {
  const membership = (role = ReadData) => ({
    account_id: "bob",
    membership_account_id: "org",
    product_id: ANALYTICS_PRODUCT_ID,
    role,
    state: MembershipState.Member,
  });
  const MANAGE = [
    Actions.InviteMembership,
    Actions.UpdateMembershipRole,
    Actions.RevokeMembership,
  ] as const;

  test("are managed by the account's owners and maintainers", () => {
    for (const s of [inOrg(Owners), inOrg(Maintainers)]) {
      expect(may(s, Actions.ListRepositoryMemberships)).toBe(true);
      for (const action of MANAGE) expect(may(s, action, membership())).toBe(true);
    }
    expect(may(inOrg(Maintainers), Actions.InviteMembership, membership(Owners))).toBe(false);
  });

  test("are not managed by its own members, whatever their role", () => {
    for (const s of [onAnalytics(Owners), onAnalytics(Maintainers), inOrg(WriteData), session("x")]) {
      expect(may(s, Actions.ListRepositoryMemberships)).toBe(false);
      for (const action of MANAGE) expect(may(s, action, membership())).toBe(false);
    }
  });

  test("a member may accept, and may leave", () => {
    const bob = session("bob");
    expect(may(bob, Actions.AcceptMembership, membership())).toBe(true);
    expect(may(bob, Actions.RevokeMembership, membership())).toBe(true);
    expect(may(bob, Actions.UpdateMembershipRole, membership())).toBe(false);
  });
});
