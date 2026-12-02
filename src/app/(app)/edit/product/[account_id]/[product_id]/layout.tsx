import { publicView } from "@/types";
import { ReactNode } from "react";
import { Pencil1Icon, PersonIcon, Link1Icon, ChatBubbleIcon, ClockIcon } from "@radix-ui/react-icons";
import { Badge, Flex } from "@radix-ui/themes";
import {
  SettingsLayout,
  ProductSelector,
  SettingsHeader,
  AccountSelector,
} from "@/components/features/settings";
import { getPageSession } from "@/lib/api/utils";
import { isAuthorized, isAdmin, isProductDisabled } from "@/lib/api/authz";
import { Actions } from "@/types";
import { productsTable, suggestionsTable } from "@/lib/clients/database";
import { notFound } from "next/navigation";
import { LinkAway } from "@/components/core/LinkAway";
import { LoginRequired } from "@/components/core";
import {
  productUrl,
  editProductDetailsUrl,
  editProductMembershipsUrl,
  editProductDataConnectionsUrl,
  editProductSuggestionsUrl,
  editProductHistoryUrl,
} from "@/lib/urls";
import { getManageableAccounts } from "@/lib/clients/lookups";

interface ProductLayoutProps {
  children: ReactNode;
  params: Promise<{ account_id: string; product_id: string }>;
}

export default async function ProductLayout({
  children,
  params,
}: ProductLayoutProps) {
  const { account_id, product_id } = await params;

  // The reads below don't depend on each other, so they start together; the
  // manageable-accounts lookup only waits for the session. Nothing they return
  // is used until the login and authorization checks have passed.
  const sessionPromise = getPageSession();
  const manageableAccountsPromise = sessionPromise.then((s) =>
    s?.account ? getManageableAccounts(s.account) : []
  );
  const [session, product, { products: listedProducts }, manageableAccounts] =
    await Promise.all([
      sessionPromise,
      productsTable.fetchById(account_id, product_id),
      productsTable.listByAccount(account_id),
      manageableAccountsPromise,
    ]);

  if (!session?.account) {
    return <LoginRequired />;
  }

  if (!product) {
    notFound();
  }

  // Whoever may delete a product reaches its settings, even where they may
  // no longer edit it, as under a disabled account.
  if (
    !isAuthorized(session, product, Actions.PutRepository) &&
    !isAuthorized(session, product, Actions.DeleteRepository)
  ) {
    notFound();
  }

  // Products of this account that the user can manage, for the dropdown.
  const manageableProducts = listedProducts.filter(
    (p) => {
      // Listed without its account; every product here has this one.
      const held = { ...p, account: product.account };
      return !isProductDisabled(held) && isAuthorized(session, held, Actions.PutRepository);
    }
  );

  const canEditProduct = isAuthorized(session, product, Actions.PutRepository);
  const canReadMembership = isAuthorized(
    session,
    product,
    Actions.ListRepositoryMemberships
  );

  const waiting = canEditProduct ? await suggestionsTable.countWaiting(`${account_id}/${product_id}`) : 0;

  const menuItems = [
    {
      id: "details",
      label: "Details",
      href: editProductDetailsUrl(account_id, product_id),
      icon: <Pencil1Icon width="16" height="16" />,
      condition:
        canEditProduct ||
        isAuthorized(session, product, Actions.DeleteRepository),
    },
    {
      id: "memberships",
      label: "Memberships",
      href: editProductMembershipsUrl(account_id, product_id),
      icon: <PersonIcon width="16" height="16" />,
      condition: canReadMembership,
    },
    {
      id: "data-connections",
      label: "Data Connections",
      href: editProductDataConnectionsUrl(account_id, product_id),
      icon: <Link1Icon width="16" height="16" />,
      condition: canEditProduct || isAdmin(session),
    },
    {
      id: "suggestions",
      // The count is the waiting ones only, and goes at zero.
      label: waiting ? (
        <>
          Suggestions <Badge color="gray" variant="solid" highContrast radius="full">{waiting}</Badge>
        </>
      ) : (
        "Suggestions"
      ),
      href: editProductSuggestionsUrl(account_id, product_id),
      icon: <ChatBubbleIcon width="16" height="16" />,
      condition: canEditProduct,
    },
    {
      id: "history",
      label: "History",
      href: editProductHistoryUrl(account_id, product_id),
      icon: <ClockIcon width="16" height="16" />,
      condition: canEditProduct,
    },
  ];

  return (
    <>
      <SettingsHeader>
        <Flex align="center" gap="4">
          <AccountSelector
            currentAccount={product.account!}
            manageableAccounts={manageableAccounts.map(publicView)}
          />
          <ProductSelector
            currentProduct={product}
            manageableProducts={manageableProducts}
          />
        </Flex>

        <LinkAway href={productUrl(product.account_id, product.product_id)}>
          View Product
        </LinkAway>
      </SettingsHeader>
      <SettingsLayout menuItems={menuItems}>{children}</SettingsLayout>
    </>
  );
}
