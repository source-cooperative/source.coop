import { publicView, type PublicAccount } from "@/types";
import { accountsTable } from "@/lib/clients/database";

/**
 * The accounts a list names, by id and in one lookup, for showing their names.
 * The pipeline and ids that no longer resolve are left out; the page shows
 * those as plain text.
 */
export async function actorAccounts(ids: (string | null)[]): Promise<Record<string, PublicAccount>> {
  const wanted = ids.filter((id): id is string => !!id && !id.startsWith("pipeline:"));
  const accounts = wanted.length ? await accountsTable.fetchManyByIds(wanted) : [];
  return Object.fromEntries(accounts.map((a) => [a.account_id, publicView(a)]));
}
