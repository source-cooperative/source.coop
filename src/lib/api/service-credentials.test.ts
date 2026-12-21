/**
 * @jest-environment node
 */

import { SignJWT, exportJWK, generateKeyPair, importJWK, type JWTPayload } from "jose";

const GITHUB = "https://token.actions.githubusercontent.com";
const AUDIENCE = "https://test.source.coop";
const SUBJECT = "repo:acme/catalog:ref:refs/heads/main";

jest.mock("@/lib/config", () => ({
  CONFIG: {
    storage: { endpoint: "https://data.test.source.coop" },
    environment: { isTest: true },
    auth: {
      oauth2: {
        issuer: "https://auth.test.source.coop",
        platformIssuers: ["https://token.actions.githubusercontent.com"],
      },
    },
  },
}));
jest.mock("@/lib/clients/database", () => ({
  accountsTable: { fetchById: jest.fn() },
  membershipsTable: { listByUser: jest.fn() },
  serviceAccountKeysTable: { fetchByHash: jest.fn(), set: jest.fn() },
  accountTrustsTable: { isTrusted: jest.fn(), touch: jest.fn() },
}));
jest.mock("@/lib/clients", () => ({ serviceAccountKeysTable: {} }));
jest.mock("@/lib/api/authz", () => ({ isAuthorized: jest.fn().mockReturnValue(true) }));
// No request scope here for `after` to defer into, so the deferred work runs inline.
jest.mock("next/server", () => ({
  ...jest.requireActual("next/server"),
  after: (task: () => unknown) => task(),
}));

import {
  accountsTable,
  accountTrustsTable,
  membershipsTable,
  serviceAccountKeysTable,
} from "@/lib/clients/database";
import { hashApiKey, mintApiKey } from "@/lib/accounts/service-account-keys";
import {
  _setPlatformJwks,
  CredentialRefused,
  UpstreamUnavailable,
  platformIssuers,
  authenticateWithApiKey,
  authenticateWithPlatformToken,
  isPlatformToken,
} from "./service-credentials";

const bot = {
  account_id: "acme--catalog",
  type: "service",
  owner_account_id: "acme",
  disabled: false,
  flags: [],
  created_at: "2026-01-01T00:00:00.000Z",
};
const person = { ...bot, account_id: "alice", type: "individual", identity_id: "ory-alice" };
const grant = { membership_id: "m1", account_id: "acme--catalog", membership_account_id: "acme" };

const minted = mintApiKey({
  account_id: bot.account_id,
  label: "ci",
  created_by: "alice",
  expires_at: null,
})!;

let privateKey: CryptoKey;

beforeAll(async () => {
  const { privateKey: priv, publicKey } = await generateKeyPair("RS256");
  privateKey = priv;
  const jwk = { ...(await exportJWK(publicKey)), kid: "gh-1", alg: "RS256" };
  _setPlatformJwks(GITHUB, async () => importJWK(jwk, "RS256"));
});

afterAll(() => _setPlatformJwks());

beforeEach(() => {
  jest.clearAllMocks();
  (accountsTable.fetchById as jest.Mock).mockImplementation(async (id: string) =>
    id === bot.account_id ? bot : id === person.account_id ? person : null
  );
  (membershipsTable.listByUser as jest.Mock).mockResolvedValue([grant]);
  (serviceAccountKeysTable.fetchByHash as jest.Mock).mockImplementation(async (hash: string) =>
    hash === minted.record.key_hash ? { ...minted.record } : null
  );
  (serviceAccountKeysTable.set as jest.Mock).mockResolvedValue(undefined);
  (accountTrustsTable.isTrusted as jest.Mock).mockResolvedValue(true);
  (accountTrustsTable.touch as jest.Mock).mockResolvedValue(undefined);
});

describe("API keys", () => {
  test("act as their service account, with its memberships, naming the key", async () => {
    const session = await authenticateWithApiKey(minted.key, null);
    expect(session).toEqual({
      identity_id: null,
      account: bot,
      memberships: [grant],
      credential: { kind: "api_key", key_id: minted.record.key_id },
    });
    expect(serviceAccountKeysTable.fetchByHash).toHaveBeenCalledWith(hashApiKey(minted.key));
    expect(serviceAccountKeysTable.set).toHaveBeenCalledWith(
      minted.record.key_hash,
      "last_used_at",
      expect.any(String)
    );
  });

  test("do not record a use again within the minute", async () => {
    (serviceAccountKeysTable.fetchByHash as jest.Mock).mockResolvedValue({
      ...minted.record,
      last_used_at: new Date().toISOString(),
    });
    expect(await authenticateWithApiKey(minted.key, null)).not.toBeNull();
    expect(serviceAccountKeysTable.set).not.toHaveBeenCalled();
  });

  test("may name their own account in Source-Account, and no other", async () => {
    expect(await authenticateWithApiKey(minted.key, bot.account_id)).not.toBeNull();
    await expect(authenticateWithApiKey(minted.key, "acme--other")).rejects.toThrow(CredentialRefused);
  });

  test.each([
    ["unknown", null],
    ["revoked", { ...minted.record, revoked_at: "2026-02-01T00:00:00.000Z" }],
    ["expired", { ...minted.record, expires_at: "2026-02-01T00:00:00.000Z" }],
    ["older than its account", { ...minted.record, created_at: "2025-01-01T00:00:00.000Z" }],
  ])("are refused when %s", async (_, record) => {
    (serviceAccountKeysTable.fetchByHash as jest.Mock).mockResolvedValue(record);
    await expect(authenticateWithApiKey(minted.key, null)).rejects.toThrow(CredentialRefused);
  });

  test("are refused when their account is disabled, or is not a service account", async () => {
    (accountsTable.fetchById as jest.Mock).mockResolvedValue({ ...bot, disabled: true });
    await expect(authenticateWithApiKey(minted.key, null)).rejects.toThrow(CredentialRefused);
    (serviceAccountKeysTable.fetchByHash as jest.Mock).mockResolvedValue({
      ...minted.record,
      account_id: person.account_id,
    });
    (accountsTable.fetchById as jest.Mock).mockResolvedValue(person);
    await expect(authenticateWithApiKey(minted.key, null)).rejects.toThrow(CredentialRefused);
  });
});

/** A token as GitHub Actions signs one, with these claims and options overridden. */
function githubToken(
  claims: JWTPayload = {},
  o: { issuer?: string; audience?: string; key?: CryptoKey; expiresAt?: number | string } = {}
) {
  return new SignJWT({ repository: "acme/catalog", ...claims })
    .setProtectedHeader({ alg: "RS256", kid: "gh-1" })
    .setIssuer(o.issuer ?? GITHUB)
    .setAudience(o.audience ?? AUDIENCE)
    .setSubject(SUBJECT)
    .setIssuedAt()
    .setExpirationTime(o.expiresAt ?? "5m")
    .sign(o.key ?? privateKey);
}

/** The detail a refusal carries. */
async function refusal(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    if (error instanceof CredentialRefused) return error.detail;
    throw error;
  }
  throw new Error("not refused");
}

describe("platform tokens", () => {
  test("are recognized by a configured issuer only", async () => {
    expect(isPlatformToken(await githubToken())).toBe(true);
    expect(isPlatformToken(await githubToken({}, { issuer: "https://evil.example" }))).toBe(false);
    expect(isPlatformToken("sck_not-a-jwt")).toBe(false);
  });

  test("act as the service account named in Source-Account, when it trusts the subject", async () => {
    const session = await authenticateWithPlatformToken(await githubToken(), bot.account_id, AUDIENCE);
    expect(session).toEqual({
      identity_id: null,
      account: bot,
      memberships: [grant],
      credential: { kind: "platform", issuer: GITHUB, subject: SUBJECT },
    });
    expect(accountTrustsTable.isTrusted).toHaveBeenCalledWith(bot.account_id, GITHUB, SUBJECT);
  });

  test("record a trust's use once a minute, not on every request", async () => {
    const token = await githubToken();
    (accountsTable.fetchById as jest.Mock).mockResolvedValue({ ...bot, account_id: "acme--fresh" });
    await authenticateWithPlatformToken(token, "acme--fresh", AUDIENCE);
    await authenticateWithPlatformToken(token, "acme--fresh", AUDIENCE);
    expect(accountTrustsTable.touch).toHaveBeenCalledTimes(1);
  });

  test("are refused without Source-Account: the account is never inferred", async () => {
    await expect(authenticateWithPlatformToken(await githubToken(), null, AUDIENCE)).rejects.toThrow(CredentialRefused);
    expect(accountTrustsTable.isTrusted).not.toHaveBeenCalled();
  });

  test("are refused when the named account does not trust the subject", async () => {
    (accountTrustsTable.isTrusted as jest.Mock).mockResolvedValue(false);
    await expect(authenticateWithPlatformToken(await githubToken(), bot.account_id, AUDIENCE)).rejects.toThrow(CredentialRefused);
  });

  test("are refused for an account that is not a service account, or does not exist", async () => {
    const token = await githubToken();
    await expect(authenticateWithPlatformToken(token, person.account_id, AUDIENCE)).rejects.toThrow(CredentialRefused);
    await expect(authenticateWithPlatformToken(token, "nobody", AUDIENCE)).rejects.toThrow(CredentialRefused);
    expect(accountTrustsTable.isTrusted).not.toHaveBeenCalled();
  });

  test("are refused when minted for another audience, such as the data proxy", async () => {
    const token = await githubToken({}, { audience: "https://data.test.source.coop" });
    await expect(authenticateWithPlatformToken(token, bot.account_id, AUDIENCE)).rejects.toThrow(CredentialRefused);
  });

  test("are refused when signed by another key", async () => {
    const { privateKey: other } = await generateKeyPair("RS256");
    const token = await githubToken({}, { key: other });
    await expect(authenticateWithPlatformToken(token, bot.account_id, AUDIENCE)).rejects.toThrow(CredentialRefused);
  });
});

describe("refusals", () => {
  test("say what to check, the same for every account-dependent failure", async () => {
    const token = await githubToken();
    const untrusted = async () => {
      (accountTrustsTable.isTrusted as jest.Mock).mockResolvedValueOnce(false);
      return refusal(authenticateWithPlatformToken(token, bot.account_id, AUDIENCE));
    };
    const details = [
      await refusal(authenticateWithPlatformToken(token, "nobody", AUDIENCE)),
      await refusal(authenticateWithPlatformToken(token, person.account_id, AUDIENCE)),
      await refusal(authenticateWithPlatformToken(token, null, AUDIENCE)),
      await untrusted(),
    ];
    expect(new Set(details).size).toBe(1);
    expect(details[0]).toMatch(/Source-Account/);
    expect(details[0]).toMatch(/trusts/);
  });

  test("name the failed claim and the audience the API expects", async () => {
    const wrongAud = await githubToken({}, { audience: "https://data.test.source.coop" });
    expect(await refusal(authenticateWithPlatformToken(wrongAud, bot.account_id, AUDIENCE))).toBe(
      `The token did not verify: its "aud" claim is not valid. A token for this API must have the audience ${AUDIENCE}.`
    );
    const expired = await githubToken({}, { expiresAt: Math.floor(Date.now() / 1000) - 120 });
    expect(await refusal(authenticateWithPlatformToken(expired, bot.account_id, AUDIENCE))).toMatch(
      /it has expired/
    );
  });

  test("refuse a disabled service account before recording a trust use", async () => {
    (accountsTable.fetchById as jest.Mock).mockResolvedValue({ ...bot, account_id: "acme--off", disabled: true });
    await expect(
      authenticateWithPlatformToken(await githubToken(), "acme--off", AUDIENCE)
    ).rejects.toThrow(CredentialRefused);
    expect(accountTrustsTable.isTrusted).not.toHaveBeenCalled();
  });

  test("refuse an HS256 token, whatever the issuer's keys", async () => {
    const forged = await new SignJWT({})
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer(GITHUB)
      .setAudience(AUDIENCE)
      .setSubject(SUBJECT)
      .setExpirationTime("5m")
      .sign(new TextEncoder().encode("x".repeat(32)));
    await expect(authenticateWithPlatformToken(forged, bot.account_id, AUDIENCE)).rejects.toThrow(
      CredentialRefused
    );
  });
});

describe("platform issuers", () => {
  test("never include Ory's or the data proxy's issuer, whatever the configuration says", () => {
    const { CONFIG } = jest.requireMock("@/lib/config");
    const configured = CONFIG.auth.oauth2.platformIssuers;
    CONFIG.auth.oauth2.platformIssuers = [GITHUB, "https://data.test.source.coop", "https://auth.test.source.coop"];
    try {
      expect(platformIssuers()).toEqual([GITHUB]);
    } finally {
      CONFIG.auth.oauth2.platformIssuers = configured;
    }
  });
});

describe("an issuer that cannot be reached", () => {
  const ISSUER = "https://down.example";
  const realFetch = global.fetch;

  beforeEach(() => {
    const { CONFIG } = jest.requireMock("@/lib/config");
    CONFIG.auth.oauth2.platformIssuers = [GITHUB, ISSUER];
  });
  afterEach(() => {
    global.fetch = realFetch;
    const { CONFIG } = jest.requireMock("@/lib/config");
    CONFIG.auth.oauth2.platformIssuers = [GITHUB];
  });

  test("is unavailable, not a refusal, and is not asked again within 30 s", async () => {
    global.fetch = jest.fn().mockResolvedValue(new Response("", { status: 502 }));
    const token = await githubToken({}, { issuer: ISSUER });
    await expect(authenticateWithPlatformToken(token, bot.account_id, AUDIENCE)).rejects.toThrow(
      UpstreamUnavailable
    );
    await expect(authenticateWithPlatformToken(token, bot.account_id, AUDIENCE)).rejects.toThrow(
      UpstreamUnavailable
    );
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  test("is unavailable when its keys cannot be fetched, whatever error the fetch raises", async () => {
    const token = await githubToken({}, { issuer: ISSUER });
    for (const error of [
      new TypeError("fetch failed"),
      Object.assign(new Error("timed out"), { code: "ERR_JWKS_TIMEOUT" }),
    ]) {
      _setPlatformJwks(ISSUER, async () => {
        throw error;
      });
      await expect(authenticateWithPlatformToken(token, bot.account_id, AUDIENCE)).rejects.toThrow(
        UpstreamUnavailable
      );
    }
  });

  test("is unavailable when discovery names another issuer", async () => {
    _setPlatformJwks();
    global.fetch = jest
      .fn()
      .mockResolvedValue(Response.json({ issuer: "https://evil.example", jwks_uri: "https://evil.example/jwks" }));
    const token = await githubToken({}, { issuer: ISSUER });
    await expect(authenticateWithPlatformToken(token, bot.account_id, AUDIENCE)).rejects.toThrow(
      UpstreamUnavailable
    );
  });
});
