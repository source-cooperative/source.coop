import { redirect } from "next/navigation";
import { editProfileUrl } from "@/lib/urls";
import { requireSession } from "@/lib/page-guards";

export default async function Redirect() {
  const session = await requireSession();
  // Redirect to the profile page as the default settings page
  redirect(editProfileUrl(session.account.account_id));
}
