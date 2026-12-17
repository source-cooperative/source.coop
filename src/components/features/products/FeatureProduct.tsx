"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Callout, Flex, Link as RadixLink, Switch, Text } from "@radix-ui/themes";
import { ExclamationTriangleIcon } from "@radix-ui/react-icons";
import { SectionHeader } from "@/components/core/SectionHeader";
import { Count } from "@/components/core/Hint";
import { setProductFeatured } from "@/lib/actions/products";
import { adminFeaturedUrl } from "@/lib/urls";

interface FeatureProductProps {
  accountId: string;
  productId: string;
  /** Where the product is among the featured products, if it is one. */
  position?: { rank: number; of: number };
}

/** Features a product on the home page and the product list, or stops. */
export function FeatureProduct({ accountId, productId, position }: FeatureProductProps) {
  const [on, setOn] = useState(!!position);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  const toggle = (next: boolean) => {
    setOn(next);
    setError(null);
    startTransition(async () => {
      // A newly featured product goes to the bottom of the list.
      const result = await setProductFeatured(accountId, productId, next);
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
        <Text as="p" size="2" color="gray">
          {position && (
            <>
              Number <Count n={position.rank} /> of <Count n={position.of} /> featured products.{" "}
            </>
          )}
          <RadixLink asChild>
            <Link href={adminFeaturedUrl()}>Reorder featured products</Link>
          </RadixLink>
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
