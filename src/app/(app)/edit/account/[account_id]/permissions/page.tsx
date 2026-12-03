import { Metadata } from "next";
import { FormTitle } from "@/components/core/FormTitle";
import { AccountFlagsForm } from "@/components/features/accounts/AccountFlagsForm";
import { accountsTable } from "@/lib/clients";
import { Box } from "@radix-ui/themes";
import { getPageSession } from "@/lib/api/utils";
import { NotAuthorizedPage } from "@/components/core";
import { notFound } from "next/navigation";
import { isAuthorized } from "@/lib/api/authz";
import { Actions } from "@/types";

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { account_id } = await params;
  const account = await accountsTable.fetchById(account_id);
  return { title: `Edit ${account!.name} permissions` };
}
interface PageProps {
  params: Promise<{ account_id: string }>;
}

export default async function PermissionsPage({ params }: PageProps) {
  const { account_id } = await params;
  const [session, account] = await Promise.all([
    getPageSession(),
    accountsTable.fetchById(account_id),
  ]);
  if (!session?.account) {
    return <NotAuthorizedPage />;
  }
  if (!account) {
    notFound();
  }
  if (!isAuthorized(session, account, Actions.GetAccountFlags)) {
    return <NotAuthorizedPage />;
  }
  return (
    <Box>
      <FormTitle
        title="Permissions"
        description="Manage this account's permissions and capabilities"
      />
      <AccountFlagsForm session={session} account={account} />
    </Box>
  );
}
