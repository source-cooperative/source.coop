import { Metadata } from "next";
import { notFound } from "next/navigation";
import { Box } from "@radix-ui/themes";
import { FormTitle } from "@/components/core/FormTitle";
import { NotAuthorizedPage } from "@/components/core";
import { FeatureProduct } from "@/components/features/products";
import { getPageSession } from "@/lib/api/utils";
import { isAdmin } from "@/lib/api/authz";
import { productsTable } from "@/lib/clients/database";
import { listFeatured } from "@/lib/operations/products";

export const metadata: Metadata = { title: "Manage product" };

interface PageProps {
  params: Promise<{ account_id: string; product_id: string }>;
}

export default async function ManageProductPage({ params }: PageProps) {
  const { account_id, product_id } = await params;
  const [session, product] = await Promise.all([
    getPageSession(),
    productsTable.fetchById(account_id, product_id),
  ]);
  if (!product) notFound();
  if (!isAdmin(session)) return <NotAuthorizedPage />;
  const featured = await listFeatured(session);
  if (!featured.ok) throw new Error(featured.message);
  const { items } = featured.value;
  const rank =
    items.findIndex((p) => p.account_id === account_id && p.product_id === product_id) + 1;
  return (
    <Box>
      <FormTitle title="Manage" description="Changes only admins make. Only admins see this page." />
      <FeatureProduct
        accountId={account_id}
        productId={product_id}
        position={rank ? { rank, of: items.length } : undefined}
      />
    </Box>
  );
}
