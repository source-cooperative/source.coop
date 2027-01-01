import { Metadata } from "next";
import { Box } from "@radix-ui/themes";
import { FormTitle } from "@/components/core/FormTitle";
import { ProfileImageUpload } from "@/components/features/profiles/ProfileImageUpload";
import { requireEditableAccount } from "@/lib/page-guards";

export const metadata: Metadata = { title: "Profile picture" };

interface PageProps {
  params: Promise<{ account_id: string }>;
}

export default async function ProfilePicturePage({ params }: PageProps) {
  const { account_id } = await params;

  const account = await requireEditableAccount(account_id);

  return (
    <Box>
      <FormTitle
        title="Profile Picture"
        description={`Manage your ${
          account.type === "individual" ? "account" : "organization"
        }'s profile picture`}
      />
      <ProfileImageUpload account={account} />
    </Box>
  );
}
