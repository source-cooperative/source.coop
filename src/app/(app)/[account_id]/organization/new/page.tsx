import { OrganizationCreationForm } from "@/components/features/organizations/OrganizationCreationForm";
import { FormTitle } from "@/components/core";
import { redirect } from "next/navigation";
import { newOrganizationUrl } from "@/lib/urls";
import { requireSession } from "@/lib/page-guards";

interface PageProps {
  params: Promise<{
    account_id: string;
  }>;
}

export default async function NewOrganizationPage({ params }: PageProps) {
  const { account_id } = await params;
  const session = await requireSession();

  if (session.account.account_id !== account_id) {
    redirect(newOrganizationUrl(session.account.account_id));
  }

  return (
    <>
      <FormTitle
        title="Create New Organization"
        description="Create a new organization to collaborate with others"
      />
      <OrganizationCreationForm ownerAccountId={session.account.account_id} />
    </>
  );
}
