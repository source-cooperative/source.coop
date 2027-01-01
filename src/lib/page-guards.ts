import "server-only";

import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { redirectIfStepUpRequired } from "@/lib/api/page-session";
import { getPageSession } from "@/lib/api/utils";
import { isAdmin, isAuthorized } from "@/lib/api/authz";
import { accountsTable, productsTable } from "@/lib/clients";
import { REQUEST_URL_HEADER, homeUrl, loginUrl } from "@/lib/urls";
import { type Account, Actions, type UserSession } from "@/types";

/**
 * The checks a page that needs a session makes for itself. Layouts aren't an
 * auth boundary (client-side navigation skips them), so each page asks here
 * before it reads a record. `notFound()` gives the same answer for a missing
 * record and a forbidden one.
 *
 * This one sends a visitor with no session to sign in, then back to the page
 * they asked for.
 */
export async function requireSession(): Promise<
  UserSession & { account: Account }
> {
  const session = await getPageSession();
  if (!session) {
    // Ory would send a session that only lacks its second factor straight back.
    await redirectIfStepUpRequired();
    redirect(loginUrl((await headers()).get(REQUEST_URL_HEADER) ?? undefined));
  }
  const { account } = session;
  if (!account) redirect(homeUrl());
  return { ...session, account };
}

export async function requireAdmin() {
  const session = await requireSession();
  if (!isAdmin(session)) notFound();
  return session;
}

/** The account, if the visitor may open its settings. */
export async function requireEditableAccount(account_id: string) {
  const [session, account] = await Promise.all([
    requireSession(),
    accountsTable.fetchById(account_id),
  ]);
  if (!account || !isAuthorized(session, account, Actions.GetAccount)) notFound();
  return account;
}

/** The product, if the visitor may open its settings. */
export async function requireEditableProduct(account_id: string, product_id: string) {
  const [session, product] = await Promise.all([
    requireSession(),
    productsTable.fetchById(account_id, product_id),
  ]);
  if (
    !product ||
    !(
      isAuthorized(session, product, Actions.PutRepository) ||
      isAuthorized(session, product, Actions.DeleteRepository)
    )
  ) {
    notFound();
  }
  return product;
}
