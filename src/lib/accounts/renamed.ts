import { permanentRedirect } from "next/navigation";
import { renamedTo } from "@/lib/operations/accounts";

/**
 * Sends a page under a renamed account's old ID to the same page under its
 * new one, with a 308. Called only once a page has found nothing, so pages
 * that find their account pay nothing for it. `rest` is the path after the
 * account ID, as its route params give it.
 */
export async function redirectIfRenamed(account_id: string, rest: string[] = []) {
  const to = await renamedTo(account_id);
  if (to) permanentRedirect(`/${[to, ...rest].join("/")}`);
}
