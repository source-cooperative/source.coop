import { Flex, Text } from "@radix-ui/themes";
import { ArrowTopRightIcon } from "@radix-ui/react-icons";
import Link from "next/link";
import type { Product, PublicAccount } from "@/types";
import { LinkAway } from "@/components/core/LinkAway";
import { AccountSelector } from "./AccountSelector";
import { ProductSelector } from "./ProductSelector";
import { SettingsHeader } from "./SettingsHeader";

interface ProductSettingsHeaderProps {
  currentProduct: Product;
  manageableAccounts: PublicAccount[];
  manageableProducts: Product[];
  /** Where View Product leads. */
  productHref: string;
}

/**
 * The bar above a product's settings: which account and product you are
 * editing, each a menu to switch, and a link back to the product page.
 */
export function ProductSettingsHeader({
  currentProduct,
  manageableAccounts,
  manageableProducts,
  productHref,
}: ProductSettingsHeaderProps) {
  return (
    <SettingsHeader>
      {/* A zero flex-basis keeps this group from ever wrapping the link onto a
          second line; the names shrink and truncate instead. */}
      <Flex align="center" gap="3" minWidth="0" flexBasis="0" flexGrow="1">
        <AccountSelector
          currentAccount={currentProduct.account!}
          manageableAccounts={manageableAccounts}
        />
        <Text color="gray" size="2" style={{ flexShrink: 0 }} aria-hidden>
          /
        </Text>
        <ProductSelector
          currentProduct={currentProduct}
          manageableProducts={manageableProducts}
        />
      </Flex>

      {/* The label would cost the names their room on a phone, so it becomes
          an icon there. */}
      <Flex display={{ initial: "none", sm: "flex" }}>
        <LinkAway href={productHref}>View Product</LinkAway>
      </Flex>
      <Flex
        display={{ initial: "flex", sm: "none" }}
        align="center"
        flexShrink="0"
      >
        <Link
          href={productHref}
          aria-label="View Product"
          title="View Product"
          style={{ display: "flex" }}
        >
          <ArrowTopRightIcon width="18" height="18" />
        </Link>
      </Flex>
    </SettingsHeader>
  );
}
