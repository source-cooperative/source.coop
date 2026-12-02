import { createRemoteJWKSet, decodeJwt, jwtVerify, type JWTPayload } from "jose";
import { CONFIG } from "@/lib/config";
import { GITHUB_ACTIONS_ISSUER } from "@/types/account-trust";
import { LOGGER } from "@/lib/logging";
import type { Pipeline } from "@/types/session";

type Keys = Parameters<typeof jwtVerify>[1];

let remote: ReturnType<typeof createRemoteJWKSet> | undefined;
const githubKeys = () =>
  (remote ??= createRemoteJWKSet(new URL(`${GITHUB_ACTIONS_ISSUER}/.well-known/jwks`)));

/** Whether `token` claims to be from GitHub Actions. Trusts nothing in it. */
export function isGithubActionsToken(token: string): boolean {
  try {
    return decodeJwt(token).iss === GITHUB_ACTIONS_ISSUER;
  } catch {
    return false;
  }
}

/**
 * Verifies a GitHub Actions OIDC token — GitHub's signature, issuer, the
 * audience this deployment names, expiry — and that it was minted for the
 * configured pipeline repository, by name and, when configured, by its
 * permanent id. Any run of that repository qualifies, on any ref: GitHub only
 * mints the token to workflows in the repository, and who may change those is
 * the repository's own access control. Null for any other token.
 */
export async function verifyPipelineToken(
  token: string,
  audience: string,
  keys: Keys = githubKeys()
): Promise<Pipeline | null> {
  const { pipelineRepository, pipelineRepositoryId } = CONFIG.catalog;
  let claims: JWTPayload;
  try {
    ({ payload: claims } = await jwtVerify(token, keys, {
      issuer: GITHUB_ACTIONS_ISSUER,
      audience,
      algorithms: ["RS256"],
      clockTolerance: 30,
    }));
  } catch (error) {
    LOGGER.warn("GitHub Actions token rejected", {
      operation: "verifyPipelineToken",
      metadata: { code: (error as { code?: string })?.code },
    });
    return null;
  }
  // Compared whole and case-sensitively: GitHub names are case-insensitive but
  // its tokens carry the repository as GitHub spells it.
  if (claims.repository !== pipelineRepository) {
    LOGGER.warn("GitHub Actions token is for another repository", {
      operation: "verifyPipelineToken",
      metadata: { repository: claims.repository },
    });
    return null;
  }
  if (pipelineRepositoryId && String(claims.repository_id) !== pipelineRepositoryId) {
    LOGGER.warn("GitHub Actions token is for a repository with another id", {
      operation: "verifyPipelineToken",
      metadata: { repository: claims.repository, repository_id: claims.repository_id },
    });
    return null;
  }
  return { repository: pipelineRepository, actor: `pipeline:github:${pipelineRepository}` };
}
