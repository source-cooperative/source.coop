import { Metadata } from "next";
import { Box } from "@radix-ui/themes";
import { FormTitle } from "@/components/core";
import { AdminUserLookup } from "@/components/features/admin/AdminUserLookup";
import { searchUsers } from "@/lib/api/user-lookup";
import { requireAdmin } from "@/lib/page-guards";

export const metadata: Metadata = {
  title: "Admin — User lookup",
};

export default async function AdminUserLookupPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const session = await requireAdmin();
  const q = (await searchParams).q?.trim() ?? "";
  const search = q
    ? await searchUsers(q, session.account?.account_id)
    : undefined;

  return (
    <Box>
      <FormTitle
        title="User lookup"
        description="Find users by username, name, or email and open their profiles."
      />
      <AdminUserLookup query={q} search={search} />
    </Box>
  );
}
