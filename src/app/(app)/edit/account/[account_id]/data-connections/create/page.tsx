import { Metadata } from "next";
import { CONFIG } from "@/lib/config";
import { notFound } from "next/navigation";
import { Box } from "@radix-ui/themes";
import { DataConnectionForm } from "@/components/features/data-connections";
import { FormTitle } from "@/components/core/FormTitle";
import { accountsTable } from "@/lib/clients";
import { canManageAccountDataConnections } from "@/lib/api/authz";
import { requireSession } from "@/lib/page-guards";

export const metadata: Metadata = {
  title: "Create data connection",
};

interface PageProps {
  params: Promise<{ account_id: string }>;
}

export default async function AccountCreateDataConnectionPage({
  params,
}: PageProps) {
  const { account_id } = await params;
  const [session, account] = await Promise.all([
    requireSession(),
    accountsTable.fetchById(account_id),
  ]);
  if (!account || !canManageAccountDataConnections(session, account)) {
    notFound();
  }

  return (
    <Box>
      <FormTitle
        title="Create Data Connection"
        description="Connect external storage this account's products can mirror to."
      />
      <DataConnectionForm
        mode="create"
        ownerAccountId={account_id}
        proxyOrigin={CONFIG.storage.endpoint}
      />
    </Box>
  );
}
