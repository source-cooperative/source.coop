"use server";

import Link from "next/link";
import { Badge, Box, Button, Flex, Heading, Text } from "@radix-ui/themes";
import { Pencil1Icon } from "@radix-ui/react-icons";
import { Actions, type Product } from "@/types";
import { TagList } from "./TagList";
import { isAuthorized } from "@/lib/api/authz";
import { getPageSession } from "@/lib/api/utils";
import { hidePendingTags, suggestionsTable } from "@/lib/clients/database";
import { editProductSuggestionsUrl, editProductUrl, suggestChangeUrl } from "@/lib/urls";
import { EditButton } from "@/components/core";
import { MarkdownViewer } from "../markdown";
import { ProductDoi } from "./ProductDoi";

interface ProductSummaryCardProps {
  product: Product;
}

export async function ProductSummaryCard({
  product: stored,
}: ProductSummaryCardProps) {
  const [session, [product]] = await Promise.all([
    getPageSession(),
    hidePendingTags([stored]),
  ]);
  const maintainer = isAuthorized(session, product, Actions.PutRepository);
  const key = `${product.account_id}/${product.product_id}`;
  // A maintainer is told what is waiting for them; anyone else who is signed
  // in is told what they have waiting.
  const waiting = maintainer
    ? await suggestionsTable.countWaiting(key)
    : session?.account
      ? await suggestionsTable.countPending(session.account.account_id, key)
      : 0;
  return (
    <Box>
      <Flex align="center" justify="between" gap="3" mb="2">
        <Heading size="8">{product.title}</Heading>
        {maintainer && (
          <Flex align="center" gap="3">
            {waiting > 0 && (
              <Badge size="3" color="amber" asChild>
                <Link href={editProductSuggestionsUrl(product.account_id, product.product_id)}>
                  {waiting} suggestion{waiting === 1 ? "" : "s"} waiting
                </Link>
              </Badge>
            )}
            <EditButton
              href={editProductUrl(product.account_id, product.product_id)}
            />
          </Flex>
        )}
      </Flex>
      {/* Everyone else who is signed in may propose a change; a maintainer
          just edits. */}
      {session?.account && !maintainer && (
        <Flex align="center" gap="3" mb="3">
          <Button asChild variant="outline" color="gray" highContrast>
            <Link href={suggestChangeUrl(product.account_id, product.product_id)}>
              <Pencil1Icon /> Suggest an edit
            </Link>
          </Button>
          {waiting > 0 && (
            <Text size="2" color="gray">
              You have {waiting} suggestion{waiting === 1 ? "" : "s"} waiting here.
            </Text>
          )}
        </Flex>
      )}
      {product.description && (
        <Text color="gray" size="4" mb="4">
          <MarkdownViewer content={product.description} />
        </Text>
      )}
      {product.metadata.tags && product.metadata.tags.length > 0 && (
        <TagList tags={product.metadata.tags} />
      )}
      {product.metadata.doi && <ProductDoi doi={product.metadata.doi} />}
    </Box>
  );
}
