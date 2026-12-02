import { Metadata } from "next";
import Link from "next/link";
import { Box, Heading, Link as RadixLink, Text } from "@radix-ui/themes";
import { LoginRequired } from "@/components/core";
import { SuggestChangeForm } from "@/components/features/suggestions";
import { getPageSession } from "@/lib";
import { suggestionsTable } from "@/lib/clients/database";
import { MAX_PENDING_PERSON } from "@/lib/operations/suggestions";
import { productUrl } from "@/lib/urls";
import { getAuthorizedProduct } from "../../[[...path]]/data";

interface PageProps {
  params: Promise<{ account_id: string; product_id: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { account_id, product_id } = await params;
  const product = await getAuthorizedProduct(account_id, product_id);
  return { title: `Suggest a change to ${product.title || product_id}` };
}

export default async function SuggestChangePage({ params }: PageProps) {
  const { account_id, product_id } = await params;
  const product = await getAuthorizedProduct(account_id, product_id);
  const session = await getPageSession();
  if (!session?.account) return <LoginRequired />;

  return (
    <Box mt="4" maxWidth="720px">
      <Heading size="6" mb="2">
        Suggest a change to {product.title || product_id}
      </Heading>
      <Text as="p" color="gray" mb="4">
        Nothing changes until someone who maintains this product accepts your suggestion.{" "}
        <RadixLink asChild>
          <Link href={productUrl(account_id, product_id)}>Back to the product</Link>
        </RadixLink>
      </Text>
      <SuggestChangeForm
        account_id={account_id}
        product_id={product_id}
        current={{
          title: product.title,
          description: product.description ?? "",
          doi: product.metadata.doi ?? null,
          tags: product.metadata.tags ?? [],
        }}
        waiting={await suggestionsTable.countPending(session.account.account_id, `${account_id}/${product_id}`)}
        limit={MAX_PENDING_PERSON}
      />
    </Box>
  );
}
