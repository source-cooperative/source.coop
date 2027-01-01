import { Metadata } from "next";
import { Box } from "@radix-ui/themes";
import { EditProfileForm } from "@/components/features/profiles/EditProfileForm";
import { FormTitle } from "@/components/core/FormTitle";
import { findEditableAccount, requireEditableAccount } from "@/lib/page-guards";

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { account_id } = await params;
  const account = await findEditableAccount(account_id);
  return { title: account ? `Edit ${account.name} profile` : "Account settings" };
}

interface PageProps {
  params: Promise<{ account_id: string }>;
}

export default async function ProfilePage({ params }: PageProps) {
  const { account_id } = await params;

  const account = await requireEditableAccount(account_id);
  return (
    <Box>
      <FormTitle
        title="Public Profile"
        description={
          account.type === "individual"
            ? "Update your public profile information"
            : "Update your organization's public profile information"
        }
      />
      <EditProfileForm account={account} />
    </Box>
  );
}
