import { Metadata } from "next";
import { Box } from "@radix-ui/themes";
import { EditProfileForm } from "@/components/features/profiles/EditProfileForm";
import { FormTitle } from "@/components/core/FormTitle";
import { requireEditableAccount } from "@/lib/page-guards";

export const metadata: Metadata = { title: "Edit profile" };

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
