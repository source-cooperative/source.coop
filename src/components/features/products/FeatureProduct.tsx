"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Callout, Flex, Switch, Text } from "@radix-ui/themes";
import { ExclamationTriangleIcon } from "@radix-ui/react-icons";
import { SectionHeader } from "@/components/core/SectionHeader";
import { setProductFeatured } from "@/lib/actions/products";

interface FeatureProductProps {
  accountId: string;
  productId: string;
  /** The product's `featured` value: 0 when it isn't featured. */
  featured: number;
}

/** Features a product on the home page and the product list, or stops. */
export function FeatureProduct({ accountId, productId, featured }: FeatureProductProps) {
  const [on, setOn] = useState(featured > 0);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  const toggle = (next: boolean) => {
    setOn(next);
    setError(null);
    startTransition(async () => {
      // A featured product keeps its place among the others if it has one.
      const result = await setProductFeatured(accountId, productId, next ? Math.max(featured, 1) : 0);
      if (result.success) router.refresh();
      else {
        setOn(!next);
        setError(result.error);
      }
    });
  };

  return (
    <SectionHeader
      title="Featured"
      description="Featured products appear on the home page and first in the product list. Only public products are listed."
    >
      <Flex direction="column" gap="3" mt="3">
        <Text as="label" size="2">
          <Flex gap="2" align="center">
            <Switch checked={on} onCheckedChange={toggle} disabled={isPending} />
            Feature this product
          </Flex>
        </Text>
        {error && (
          <Callout.Root color="red">
            <Callout.Icon>
              <ExclamationTriangleIcon />
            </Callout.Icon>
            <Callout.Text>{error}</Callout.Text>
          </Callout.Root>
        )}
      </Flex>
    </SectionHeader>
  );
}
