import { after } from "next/server";
import { createRemoteJWKSet, decodeJwt, jwtVerify, type JWTPayload, type JWTVerifyGetKey } from "jose";
import { CONFIG } from "@/lib/config";
import { accountsTable, serviceAccountKeysTable } from "@/lib/clients/database";
import { hashApiKey } from "@/lib/accounts/service-account-keys";
import { checkTrust } from "@/lib/accounts/account-trusts";
import { LOGGER } from "@/lib/logging";
import { isServiceAccount, keyRefusal, UserSession } from "@/types";
import { sessionForAccount } from "./oidc";
import { oryIssuers } from "./ory-access-token";

/**
 * A service account's own credentials at the API (ADR-017): its API keys
 * (ADR-013), and tokens from a platform identity provider it trusts (ADR-009,
 * ADR-014). Each resolves to the same session any other credential for the
 * account would, so what it may do is the account's memberships alone.
 *
 * A refusal throws `CredentialRefused`, whose `detail` the 401 carries. Every
 * refusal that depends on an account (whether it exists, is a service account,
 * holds the key, trusts the subject) has the same detail, so the answer says
 * what to check without saying which account exists. The log says which.
 */

/** The header a caller names the service account it acts as in. */
export const SOURCE_ACCOUNT_HEADER = "Source-Account";

/** A bearer token refused; `detail` tells the caller what to check. */
export class CredentialRefused extends Error {
  constructor(readonly detail: string) {
    super(detail);
    this.name = "CredentialRefused";
  }
}

/** A token that could not be judged, because its issuer's keys could not be read. */
export class UpstreamUnavailable extends Error {
  /** Seconds before trying again is worth it. */
  readonly retryAfter = Math.ceil(DISCOVERY_RETRY_MS / 1000);
  constructor(message: string) {
    super(message);
    this.name = "UpstreamUnavailable";
  }
}

const KEY_REFUSED =
  "The API key was refused. Check that it is not revoked or expired, that its service account is not disabled, and that Source-Account, if you send it, names the key's own service account.";

const TRUST_REFUSED =
  "The token was refused for the service account in Source-Account. Check that Source-Account names the service account's id, and that the service account trusts this token's issuer and subject.";

/**
 * How long a recorded use stands before another is written. A key or trust
 * shows when it was last used, to the minute; a job calling the API in a loop
 * should not write the record on every request.
 */
const USE_RECORD_INTERVAL_MS = 60_000;

/** How long an issuer's discovery may take, and how long a failed one is kept. */
const DISCOVERY_TIMEOUT_MS = 5_000;
const DISCOVERY_RETRY_MS = 30_000;

function refuse(
  operation: string,
  reason: string,
  detail: string,
  metadata: Record<string, unknown> = {}
): never {
  LOGGER.warn("Service credential refused", { operation, metadata: { reason, ...metadata } });
  throw new CredentialRefused(detail);
}

/**
 * Verifies an API key and resolves it to its service account's session. The
 * key record is read on every request, so a revoked key stops at the next
 * one. `sourceAccount`, when the caller sent one, must be the key's account.
 */
export async function authenticateWithApiKey(
  key: string,
  sourceAccount: string | null
): Promise<UserSession> {
  const operation = "authenticateWithApiKey";
  const record = await serviceAccountKeysTable.fetchByHash(hashApiKey(key));
  const account = record ? await accountsTable.fetchById(record.account_id) : null;
  const meta = { key_id: record?.key_id, account_id: record?.account_id };
  const reason =
    keyRefusal(record, account) ?? (account && !isServiceAccount(account) ? "not a service account" : null);
  if (!record || !account || reason) return refuse(operation, reason ?? "unknown", KEY_REFUSED, meta);
  if (sourceAccount !== null && sourceAccount !== record.account_id) {
    return refuse(operation, "Source-Account names another account", KEY_REFUSED, { ...meta, sourceAccount });
  }

  const last = record.last_used_at ? Date.parse(record.last_used_at) : 0;
  if (Date.now() - last > USE_RECORD_INTERVAL_MS) {
    after(() =>
      serviceAccountKeysTable
        .set(record.key_hash, "last_used_at", new Date().toISOString())
        .catch((error: unknown) =>
          LOGGER.warn("Could not record API key use", {
            operation,
            metadata: { ...meta, error: error instanceof Error ? error.message : String(error) },
          })
        )
    );
  }
  const session = await sessionForAccount(account, account.account_id, operation, {
    kind: "api_key",
    key_id: record.key_id,
  });
  return session ?? refuse(operation, "disabled", KEY_REFUSED, meta);
}

let warnedIssuers = false;

/**
 * The configured platform issuers, less any that would let a token reach
 * another verifier's trust: Ory's (people), and the data proxy's (whose
 * assertions only read). Listing either is a misconfiguration, logged once.
 */
export function platformIssuers(): string[] {
  const reserved = new Set([...oryIssuers(), CONFIG.storage.endpoint].filter(Boolean));
  const issuers = CONFIG.auth.oauth2.platformIssuers;
  const allowed = issuers.filter((issuer) => !reserved.has(issuer));
  if (allowed.length !== issuers.length && !warnedIssuers) {
    warnedIssuers = true;
    LOGGER.error("API_PLATFORM_ISSUERS lists Ory's or the data proxy's issuer; ignoring it", {
      operation: "platformIssuers",
      metadata: { ignored: issuers.filter((issuer) => reserved.has(issuer)) },
    });
  }
  return allowed;
}

/** Whether a bearer token claims a configured platform issuer, read unverified only to route it. */
export function isPlatformToken(token: string): boolean {
  try {
    const { iss } = decodeJwt(token);
    return typeof iss === "string" && platformIssuers().includes(iss);
  } catch {
    return false;
  }
}

type Discovery = { jwks: Promise<JWTVerifyGetKey>; failedAt?: number };
const jwksByIssuer = new Map<string, Discovery>();

/** @internal Exposed for testing — supply a local key resolver for an issuer, or clear them all. */
export function _setPlatformJwks(issuer?: string, fn?: JWTVerifyGetKey) {
  if (!CONFIG.environment.isTest) {
    throw new Error("_setPlatformJwks is only available in test mode");
  }
  if (issuer && fn) jwksByIssuer.set(issuer, { jwks: Promise.resolve(fn) });
  else jwksByIssuer.clear();
}

async function discover(issuer: string): Promise<JWTVerifyGetKey> {
  const response = await fetch(`${issuer.replace(/\/+$/, "")}/.well-known/openid-configuration`, {
    signal: AbortSignal.timeout(DISCOVERY_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`OIDC discovery for ${issuer} answered ${response.status}`);
  const discovery = (await response.json()) as { issuer?: string; jwks_uri?: string };
  if (discovery.issuer !== issuer || !discovery.jwks_uri?.startsWith("https://")) {
    throw new Error(`OIDC discovery for ${issuer} names another issuer or no https jwks_uri`);
  }
  return createRemoteJWKSet(new URL(discovery.jwks_uri), { timeoutDuration: DISCOVERY_TIMEOUT_MS });
}

/**
 * An issuer's keys, from the `jwks_uri` its OIDC discovery document names.
 * Read once per instance. A failed read is kept for `DISCOVERY_RETRY_MS`, so
 * an outage at the issuer costs each instance one wait, not one per request.
 */
async function platformJwks(issuer: string): Promise<JWTVerifyGetKey> {
  let entry = jwksByIssuer.get(issuer);
  if (!entry || (entry.failedAt && Date.now() - entry.failedAt > DISCOVERY_RETRY_MS)) {
    const fresh: Discovery = { jwks: discover(issuer) };
    fresh.jwks.catch(() => (fresh.failedAt = Date.now()));
    jwksByIssuer.set(issuer, fresh);
    entry = fresh;
  }
  try {
    return await entry.jwks;
  } catch (error) {
    LOGGER.error("Could not read a platform issuer's keys", {
      operation: "platformJwks",
      metadata: { issuer, error: error instanceof Error ? error.message : String(error) },
    });
    throw new UpstreamUnavailable(`Could not read the keys of ${issuer}`);
  }
}

/** jose codes that judge the token; anything else, a fetch error with no code included, is a failure to read the issuer's keys. */
const TOKEN_FAULTS = new Set([
  "ERR_JWT_EXPIRED",
  "ERR_JWT_CLAIM_VALIDATION_FAILED",
  "ERR_JWS_SIGNATURE_VERIFICATION_FAILED",
  "ERR_JWS_INVALID",
  "ERR_JWT_INVALID",
  "ERR_JOSE_ALG_NOT_ALLOWED",
  "ERR_JOSE_NOT_SUPPORTED",
  "ERR_JWKS_NO_MATCHING_KEY",
  "ERR_JWKS_MULTIPLE_MATCHING_KEYS",
]);

/** What a caller should fix about a token that did not verify. */
function verifyDetail(code: string | undefined, claim: string | undefined, audience: string) {
  const why =
    code === "ERR_JWT_EXPIRED"
      ? "it has expired"
      : claim
        ? `its "${claim}" claim is not valid`
        : code === "ERR_JOSE_ALG_NOT_ALLOWED"
          ? "it is not signed with RS256"
          : "its signature does not verify against the issuer's keys";
  return `The token did not verify: ${why}. A token for this API must have the audience ${audience}.`;
}

/** When each trust last had a use written from this instance. Bounded by clearing. */
const trustUseRecorded = new Map<string, number>();

function shouldRecordTrustUse(id: string) {
  const now = Date.now();
  if (now - (trustUseRecorded.get(id) ?? 0) <= USE_RECORD_INTERVAL_MS) return false;
  if (trustUseRecorded.size >= 1000) trustUseRecorded.clear();
  trustUseRecorded.set(id, now);
  return true;
}

/**
 * Verifies a platform identity provider's token for `audience` and resolves
 * it to the service account named in `Source-Account`, if that account trusts
 * the token's issuer and subject. The account is never inferred from the
 * subject: several accounts may trust one, as with `RoleArn` at the proxy.
 */
export async function authenticateWithPlatformToken(
  token: string,
  sourceAccount: string | null,
  audience: string
): Promise<UserSession> {
  const operation = "authenticateWithPlatformToken";
  let issuer = "";
  let payload: JWTPayload;
  try {
    issuer = String(decodeJwt(token).iss);
    ({ payload } = await jwtVerify(token, await platformJwks(issuer), {
      issuer,
      audience,
      // Pinned, as for every token the API takes, against algorithm confusion.
      algorithms: ["RS256"],
      clockTolerance: 30,
    }));
  } catch (error) {
    if (error instanceof UpstreamUnavailable) throw error;
    const e = error as { code?: string; claim?: string; message?: string };
    if (!e?.code || !TOKEN_FAULTS.has(e.code)) {
      LOGGER.error("Could not verify a platform token", {
        operation,
        metadata: { issuer, error_code: e.code, error_message: e.message },
      });
      throw new UpstreamUnavailable(`Could not read the keys of ${issuer}`);
    }
    return refuse(operation, "token did not verify", verifyDetail(e?.code, e?.claim, audience), {
      issuer,
      expected_aud: audience,
      error_code: e?.code,
      error_claim: e?.claim,
      error_message: e?.message,
    });
  }

  const subject = payload.sub;
  if (!subject) {
    return refuse(operation, "no subject", "The token did not verify: it has no \"sub\" claim.", { issuer });
  }
  if (!sourceAccount) return refuse(operation, "no Source-Account", TRUST_REFUSED, { issuer, subject });
  const meta = { issuer, subject, account_id: sourceAccount };
  const account = await accountsTable.fetchById(sourceAccount);
  if (!account || !isServiceAccount(account)) return refuse(operation, "not a service account", TRUST_REFUSED, meta);
  if (account.disabled) return refuse(operation, "disabled", TRUST_REFUSED, meta);
  const id = JSON.stringify([sourceAccount, issuer, subject]);
  const trusted = await checkTrust(sourceAccount, issuer, subject, {
    record: shouldRecordTrustUse(id),
    operation,
  });
  if (!trusted) {
    trustUseRecorded.delete(id);
    return refuse(operation, "untrusted subject", TRUST_REFUSED, meta);
  }
  const session = await sessionForAccount(account, subject, operation, { kind: "platform", issuer, subject });
  return session ?? refuse(operation, "disabled", TRUST_REFUSED, meta);
}
