import { Flex, Text } from "@radix-ui/themes";
import { ArrowTopRightIcon, ChevronRightIcon } from "@radix-ui/react-icons";
import Link from "next/link";
import type { Product, PublicAccount } from "@/types";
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

      {/* The label would cost the names their room on a phone, so there it
          gives way to an arrow icon. */}
      <Link
        href={productHref}
        aria-label="View Product"
        style={{ display: "flex", alignItems: "center", flexShrink: 0 }}
      >
        <Flex align="center" gap="2" display={{ initial: "none", sm: "flex" }}>
          <Text size="1">View Product</Text>
          <ChevronRightIcon width="14" height="14" />
        </Flex>
        <Flex display={{ initial: "flex", sm: "none" }}>
          <ArrowTopRightIcon width="18" height="18" />
        </Flex>
      </Link>
    </SettingsHeader>
  );
}
