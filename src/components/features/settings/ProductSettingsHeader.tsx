import { Flex } from "@radix-ui/themes";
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
      <Flex align="center" gap="4" minWidth="0" maxWidth="100%">
        <AccountSelector
          currentAccount={currentProduct.account!}
          manageableAccounts={manageableAccounts}
        />
        <ProductSelector
          currentProduct={currentProduct}
          manageableProducts={manageableProducts}
        />
      </Flex>

      <LinkAway href={productHref}>View Product</LinkAway>
    </SettingsHeader>
  );
}
