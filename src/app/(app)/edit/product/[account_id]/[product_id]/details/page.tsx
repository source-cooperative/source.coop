import { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductCreationForm } from "@/components/features/products/ProductCreationForm";
import { DeleteProductModal } from "@/components/features/products/DeleteProductModal";
import {
  accountsTable,
  dataConnectionsTable,
  tagsTable,
  tagProps,
} from "@/lib/clients/database";
import { getPageSession } from "@/lib";
import { findEditableProduct, requireEditableProduct } from "@/lib/page-guards";
import { isAuthorized, isAdmin } from "@/lib/api/authz";
import {
  Actions,
  DataConnection,
  DataConnectionObjectSchema,
} from "@/types";
import { DangerZone } from "@/components/core";

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { account_id, product_id } = await params;
  const product = await findEditableProduct(account_id, product_id);
  return { title: product ? `Edit ${product.title} details` : "Product settings" };
}

interface PageProps {
  params: Promise<{ account_id: string; product_id: string }>;
}

export default async function DetailsPage({ params }: PageProps) {
  const { account_id, product_id } = await params;

  const [product, account, session, tags] = await Promise.all([
    requireEditableProduct(account_id, product_id),
    accountsTable.fetchById(account_id),
    getPageSession(),
    tagsTable.listAll(),
  ]);

  if (!account) {
    notFound();
  }

  // Resolve the product's data connection so the visibility options stay
  // constrained to what that connection allows. Credentials are stripped before
  // the connection reaches the client form.
  const connection = await dataConnectionsTable.fetchById(
    product.metadata.primary_mirror
  );
  const dataConnections: DataConnection[] = connection
    ? [
        DataConnectionObjectSchema.omit({ authentication: true }).parse(
          connection
        ),
      ]
    : [];

  const canEdit = isAuthorized(session, product, Actions.PutRepository);
  const canDelete = isAuthorized(session, product, Actions.DeleteRepository);
  // Keeping the underlying data on delete is allowed for non-system
  // (account-owned) connections, or for admins on any connection. The server
  // re-checks this; this only decides whether to offer the option in the UI.
  const canPreserveData = !!connection?.owner || isAdmin(session);

  return (
    <>
      {canEdit && (
        <ProductCreationForm
          potentialOwnerAccounts={[account]}
          product={product}
          dataConnections={dataConnections}
          mode="edit"
          {...tagProps(tags, product.metadata.tags)}
        />
      )}

      {canDelete && (
        <DangerZone
          title="Delete this product"
          description="Permanent. Removes the product record, its memberships and its access records. Whether the underlying objects go too depends on the data connection."
          action={
            <DeleteProductModal
              accountId={account_id}
              productId={product_id}
              canPreserveData={canPreserveData}
              dataReadOnly={!!connection?.read_only}
            />
          }
        />
      )}
    </>
  );
}
