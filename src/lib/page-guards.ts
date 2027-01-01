import "server-only";

import { notFound } from "next/navigation";
import { getPageSession } from "@/lib/api/utils";
import { isAdmin, isAuthorized } from "@/lib/api/authz";
import { accountsTable, productsTable } from "@/lib/clients";
import { Actions, type UserSession } from "@/types";

/**
 * The checks a settings or admin page makes for itself. Layouts aren't an auth
 * boundary (client-side navigation skips them), so each page that reads a
 * record asks here first. `notFound()` gives the same answer for a missing
 * record and a forbidden one.
 *
 * The `find…` forms answer null instead, for `generateMetadata`, which must
 * not turn the layout's sign-in page into a 404.
 */
export async function requireAdmin(): Promise<UserSession> {
  const session = await getPageSession();
  if (!session || !isAdmin(session)) notFound();
  return session;
}

/** The account, if the visitor may open its settings. */
export async function findEditableAccount(account_id: string) {
  const [session, account] = await Promise.all([
    getPageSession(),
    accountsTable.fetchById(account_id),
  ]);
  return account && isAuthorized(session, account, Actions.GetAccount)
    ? account
    : null;
}

export async function requireEditableAccount(account_id: string) {
  return (await findEditableAccount(account_id)) ?? notFound();
}

/** The product, if the visitor may open its settings. */
export async function findEditableProduct(account_id: string, product_id: string) {
  const [session, product] = await Promise.all([
    getPageSession(),
    productsTable.fetchById(account_id, product_id),
  ]);
  return product &&
    (isAuthorized(session, product, Actions.PutRepository) ||
      isAuthorized(session, product, Actions.DeleteRepository))
    ? product
    : null;
}

export async function requireEditableProduct(account_id: string, product_id: string) {
  return (await findEditableProduct(account_id, product_id)) ?? notFound();
}
