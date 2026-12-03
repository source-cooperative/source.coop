import { Container, Box } from "@radix-ui/themes";
import { OrganizationProfile } from "@/components/features/profiles/OrganizationProfile";
import { PendingInvitationBanner } from "@/components/features/memberships/PendingInvitationBanner";
import {
  accountsTable,
  hidePendingTags,
  isIndividualAccount,
  membershipsTable,
  productsTable,
} from "@/lib/clients/database";
import {
  type IndividualAccount,
  type OrganizationalAccount,
  Actions,
  MembershipRole,
  MembershipState,
} from "@/types";
import { getPageSession } from "@/lib/api/utils";
import {
  canCreateProductForAccount,
  canListOnProfile,
  isAuthorized,
} from "@/lib/api/authz";
import { getPendingInvitation } from "@/lib/actions/memberships";
import { publicView } from "@/types";

interface OrganizationProfilePageProps {
  account: OrganizationalAccount;
}

export async function OrganizationProfilePage({
  account,
}: OrganizationProfilePageProps) {
  const session = await getPageSession();

  let [memberships, { products }] = await Promise.all([
    membershipsTable.listByAccount(account.account_id),
    productsTable.listByAccount(account.account_id),
  ]);

  memberships = memberships
    // Only consider active memberships
    .filter((membership) => membership.state === MembershipState.Member)
    // Only consider memberships that are not product-specific
    .filter((membership) => membership.product_id === undefined);

  // The member accounts, the tag filter and the invitation banner need only
  // what is already loaded, so they load together.
  const owner = publicView(account);
  const [memberAccounts, visibleProducts, pendingInvitation] =
    await Promise.all([
      accountsTable.fetchManyByIds(
        memberships.map((membership) => membership.account_id)
      ),
      // Authorized with the account attached, so a disabled one disables its
      // products; the listing itself stays without it, as the profile it sits
      // on already says who provides them.
      hidePendingTags(
        products.filter((product) =>
          canListOnProfile(session, { ...product, account: owner })
        )
      ),
      getPendingInvitation(account.account_id),
    ]);
  products = visibleProducts;
  const relatedUserAccounts = new Map(
    memberAccounts.map((account) => [account.account_id, account])
  );

  const owners = memberships
    .filter((membership) => membership.role === MembershipRole.Owners)
    .map((membership) => relatedUserAccounts.get(membership.account_id))
    .filter(
      (account): account is IndividualAccount =>
        !!account && isIndividualAccount(account)
    );

  const admins = memberships
    .filter((membership) => membership.role === MembershipRole.Maintainers)
    .map((membership) => relatedUserAccounts.get(membership.account_id))
    .filter(
      (account): account is IndividualAccount =>
        !!account && isIndividualAccount(account)
    );

  const members = memberships
    .filter((membership) => membership.role === MembershipRole.ReadData)
    .map((membership) => relatedUserAccounts.get(membership.account_id))
    .filter(
      (account): account is IndividualAccount =>
        !!account && isIndividualAccount(account)
    );

  return (
    <Container size="4">
      {/* Show pending invitation banner if exists */}
      {pendingInvitation && (
        <PendingInvitationBanner
          invitation={pendingInvitation}
          organizationName={account.name}
        />
      )}

      <Box py="6">
        <OrganizationProfile
          account={publicView(account)}
          email={account.emails?.find((e) => e.is_primary)?.address}
          products={products}
          owners={owners.map(publicView)}
          admins={admins.map(publicView)}
          members={members.map(publicView)}
          canEdit={isAuthorized(session, account, Actions.PutAccountProfile)}
          canCreateProduct={canCreateProductForAccount(session, account)}
        />
      </Box>
    </Container>
  );
}
