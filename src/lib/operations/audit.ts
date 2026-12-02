import type { UserSession } from "@/types";
import type { Audit } from "@/lib/clients/database/product-events";

/** A change a signed-in person makes themselves, for the product's history. */
export const auditAs = (session: UserSession): Audit => ({
  actor: session.account!.account_id,
  source: "user",
});
