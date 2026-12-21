import { after } from "next/server";
import { accountTrustsTable } from "@/lib/clients/database";
import { LOGGER } from "@/lib/logging";

/**
 * Whether `account_id` trusts a platform token's issuer and subject to act as
 * it (ADR-014). The one check behind both places a workload's token is taken:
 * the proxy's assume-role exchange, and the API itself (ADR-017).
 *
 * With `record`, a trusted use is written to the trust's `last_used_at`,
 * best-effort and after the response, so a throttled write neither delays nor
 * refuses a trusted workload.
 */
export async function checkTrust(
  account_id: string,
  issuer: string,
  subject: string,
  { record, operation }: { record: boolean; operation: string }
): Promise<boolean> {
  const trusted = await accountTrustsTable.isTrusted(account_id, issuer, subject);
  if (trusted && record) {
    after(() =>
      accountTrustsTable.touch(account_id, issuer, subject).catch((error: unknown) =>
        LOGGER.warn("Could not record trust use", {
          operation,
          metadata: {
            account_id,
            issuer,
            subject,
            error: error instanceof Error ? error.message : String(error),
          },
        })
      )
    );
  }
  return trusted;
}
