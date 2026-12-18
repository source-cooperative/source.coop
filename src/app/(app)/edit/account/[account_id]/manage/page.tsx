import { Metadata } from "next";
import { notFound } from "next/navigation";
import { Box } from "@radix-ui/themes";
import { FormTitle } from "@/components/core/FormTitle";
import { NotAuthorizedPage } from "@/components/core";
import { RenameAccount } from "@/components/features/accounts";
import { getPageSession } from "@/lib/api/utils";
import { planRename } from "@/lib/operations/accounts";

export const metadata: Metadata = { title: "Manage account" };

interface PageProps {
  params: Promise<{ account_id: string }>;
}

export default async function ManageAccountPage({ params }: PageProps) {
  const { account_id } = await params;
  const plan = await planRename(await getPageSession(), account_id);
  if (!plan.ok) {
    if (plan.error === "not_found") notFound();
    return <NotAuthorizedPage />;
  }
  return (
    <Box>
      <FormTitle title="Manage" description="Changes to the account itself. Only admins see this page." />
      <RenameAccount accountId={account_id} plan={plan.value} />
    </Box>
  );
}
