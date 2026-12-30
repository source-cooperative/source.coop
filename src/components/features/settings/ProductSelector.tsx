"use client";

import { useState } from "react";
import { Flex, Text, DropdownMenu } from "@radix-ui/themes";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Product } from "@/types";
import { editProductViewUrl } from "@/lib/urls";
import { ChevronIcon } from "@/components/icons";
import { dropdownMenuLinkStyle } from "@/components/layout/DropdownSection";

interface ProductSelectorProps {
  currentProduct: Product;
  manageableProducts: Product[];
}

export function ProductSelector({
  currentProduct,
  manageableProducts,
}: ProductSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const pathname = usePathname();

  // Extract current view from pathname (last segment)
  const pathParts = pathname.split("/");
  const currentView = pathParts[pathParts.length - 1];

  return (
    <DropdownMenu.Root open={isOpen} onOpenChange={setIsOpen}>
      <DropdownMenu.Trigger>
        {/* TODO: Handle empty state */}
        <Flex
          align="center"
          gap="2"
          minWidth="0"
          style={{ cursor: "pointer" }}
        >
          <ProductDisplay product={currentProduct} truncate />
          <ChevronIcon isOpen={isOpen} />
        </Flex>
      </DropdownMenu.Trigger>

      <DropdownMenu.Content variant="soft">
        {/* TODO: Handle empty state */}
        {manageableProducts.map((product) => {
          const href = editProductViewUrl(
            product.account_id,
            product.product_id,
            currentView
          );
          return (
            <DropdownMenu.Item key={product.product_id} asChild>
              <Link href={href} style={dropdownMenuLinkStyle}>
                <ProductDisplay
                  product={product}
                  selected={product.product_id === currentProduct.product_id}
                />
              </Link>
            </DropdownMenu.Item>
          );
        })}
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  );
}

function ProductDisplay({
  product,
  selected,
  truncate,
}: {
  product: Product;
  selected?: boolean;
  truncate?: boolean;
}) {
  return (
    <Text
      size="2"
      color="gray"
      weight={selected ? "bold" : "regular"}
      truncate={truncate}
    >
      {product.title}
    </Text>
  );
}
