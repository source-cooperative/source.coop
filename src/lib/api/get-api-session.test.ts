/**
 * @jest-environment node
 */

import { NextRequest } from "next/server";

jest.mock("@/lib/config", () => ({
  CONFIG: {
    storage: { endpoint: "https://data.test.source.coop" },
    environment: { isTest: true },
    auth: {
      accessToken: "",
      api: { backendUrl: "https://auth.test.source.coop" },
      oauth2: {
        issuer: "https://auth.test.source.coop",
        platformIssuers: ["https://token.actions.githubusercontent.com"],
      },
    },
  },
}));
jest.mock("@ory/nextjs/app", () => ({ getServerSession: jest.fn() }));
// A request carrying an Ory session cookie, so getOrySession reaches the mocked whoami.
jest.mock("next/headers", () => ({
  headers: async () => new Headers({ cookie: "ory_session_test=abc" }),
}));
jest.mock("@/lib/clients/database", () => ({
  accountsTable: {},
  membershipsTable: {},
  isIndividualAccount: jest.fn(),
}));
jest.mock("./oidc", () => ({ authenticateWithOidcToken: jest.fn() }));
jest.mock("./service-credentials", () => ({
  ...jest.requireActual("./service-credentials"),
  authenticateWithApiKey: jest.fn(),
  authenticateWithPlatformToken: jest.fn(),
}));
jest.mock("./ory-access-token", () => ({
  ...jest.requireActual("./ory-access-token"),
  authenticateWithOryAccessToken: jest.fn(),
}));

import { getServerSession } from "@ory/nextjs/app";
import { getApiSession } from "./utils";
import { authenticateWithOidcToken } from "./oidc";
import { authenticateWithOryAccessToken } from "./ory-access-token";
import {
  authenticateWithApiKey,
  authenticateWithPlatformToken,
} from "./service-credentials";
import { apiKeyChecksum } from "@/types";

/** An unsigned JWT naming `iss`; routing reads the claim, the verifiers check it. */
const jwt = (iss: string) =>
  ["e30", Buffer.from(JSON.stringify({ iss })).toString("base64url"), "sig"].join(".");

const request = (authorization?: string, method = "GET", sourceAccount?: string) =>
  new NextRequest("https://test.source.coop/api/v1/products", {
    method,
    headers: {
      ...(authorization && { Authorization: authorization }),
      ...(sourceAccount && { "Source-Account": sourceAccount }),
    },
  });

/** A key whose checksum holds, as only the API-key verifier should see. */
const KEY_BODY = "0123456789abcdefghijABCDEFGHIJ";
const apiKey = `sck_${KEY_BODY}${apiKeyChecksum(KEY_BODY)}`;
const bot = { account: { account_id: "acme--catalog" } };

const alice = { account: { account_id: "alice" } };

beforeEach(() => jest.clearAllMocks());

test("an Ory access token goes to the Ory verifier, for this origin", async () => {
  (authenticateWithOryAccessToken as jest.Mock).mockResolvedValue(alice);
  const token = jwt("https://auth.test.source.coop");

  expect(await getApiSession(request(`Bearer ${token}`))).toBe(alice);
  expect(authenticateWithOryAccessToken).toHaveBeenCalledWith(
    token,
    "https://test.source.coop",
  );
  expect(authenticateWithOidcToken).not.toHaveBeenCalled();
});

test("a configured audience replaces the origin, as on Vercel previews", async () => {
  const { CONFIG } = jest.requireMock("@/lib/config");
  CONFIG.auth.oauth2.audience = "https://staging.test.source.coop";
  try {
    (authenticateWithOryAccessToken as jest.Mock).mockResolvedValue(alice);
    const token = jwt("https://auth.test.source.coop");

    expect(await getApiSession(request(`Bearer ${token}`))).toBe(alice);
    expect(authenticateWithOryAccessToken).toHaveBeenCalledWith(
      token,
      "https://staging.test.source.coop",
    );
  } finally {
    delete CONFIG.auth.oauth2.audience;
  }
});

test("a rejected Ory token falls back to nothing, not the proxy or the cookie", async () => {
  (authenticateWithOryAccessToken as jest.Mock).mockResolvedValue(null);
  const token = jwt("https://auth.test.source.coop/");

  expect(await getApiSession(request(`Bearer ${token}`))).toBeNull();
  expect(authenticateWithOidcToken).not.toHaveBeenCalled();
  expect(getServerSession).not.toHaveBeenCalled();
});

test("a proxy-signed token still goes to the proxy verifier", async () => {
  (authenticateWithOidcToken as jest.Mock).mockResolvedValue(alice);
  const authorization = `Bearer ${jwt("https://data.test.source.coop")}`;

  expect(await getApiSession(request(authorization))).toBe(alice);
  expect(authenticateWithOidcToken).toHaveBeenCalledWith(
    authorization,
    "https://test.source.coop",
  );
  expect(authenticateWithOryAccessToken).not.toHaveBeenCalled();
});

test.each(["POST", "PUT", "PATCH", "DELETE"])(
  "a proxy-signed token never writes, on %s, nor falls back to the cookie",
  async (method) => {
    (authenticateWithOidcToken as jest.Mock).mockResolvedValue(alice);
    const authorization = `Bearer ${jwt("https://data.test.source.coop")}`;

    expect(await getApiSession(request(authorization, method))).toBeNull();
    expect(authenticateWithOidcToken).not.toHaveBeenCalled();
    expect(getServerSession).not.toHaveBeenCalled();
  },
);

test("an Ory access token still writes", async () => {
  (authenticateWithOryAccessToken as jest.Mock).mockResolvedValue(alice);
  const token = jwt("https://auth.test.source.coop");

  expect(await getApiSession(request(`Bearer ${token}`, "POST"))).toBe(alice);
});

test.each(["GET", "POST", "PATCH", "DELETE"])(
  "an API key goes to the key verifier, and may write, on %s",
  async (method) => {
    (authenticateWithApiKey as jest.Mock).mockResolvedValue(bot);
    expect(await getApiSession(request(`Bearer ${apiKey}`, method, "acme--catalog"))).toBe(bot);
    expect(authenticateWithApiKey).toHaveBeenCalledWith(apiKey, "acme--catalog");
    expect(authenticateWithOidcToken).not.toHaveBeenCalled();
    expect(authenticateWithOryAccessToken).not.toHaveBeenCalled();
  },
);

test("a key-shaped token whose checksum fails is no key, and gets no write", async () => {
  const mangled = apiKey.slice(0, -1) + (apiKey.endsWith("A") ? "B" : "A");
  expect(await getApiSession(request(`Bearer ${mangled}`, "POST"))).toBeNull();
  expect(authenticateWithApiKey).not.toHaveBeenCalled();
});

test.each(["GET", "POST"])(
  "a platform token goes to the platform verifier with Source-Account, on %s",
  async (method) => {
    (authenticateWithPlatformToken as jest.Mock).mockResolvedValue(bot);
    const token = jwt("https://token.actions.githubusercontent.com");
    expect(await getApiSession(request(`Bearer ${token}`, method, "acme--catalog"))).toBe(bot);
    expect(authenticateWithPlatformToken).toHaveBeenCalledWith(
      token,
      "acme--catalog",
      "https://test.source.coop",
    );
    expect(authenticateWithOidcToken).not.toHaveBeenCalled();
  },
);

test("a refused service credential falls back to nothing, not the proxy or the cookie", async () => {
  (authenticateWithPlatformToken as jest.Mock).mockResolvedValue(null);
  const token = jwt("https://token.actions.githubusercontent.com");
  expect(await getApiSession(request(`Bearer ${token}`))).toBeNull();
  expect(authenticateWithOidcToken).not.toHaveBeenCalled();
  expect(getServerSession).not.toHaveBeenCalled();
});

test("Source-Account beside a person's token is refused, not ignored", async () => {
  const token = jwt("https://auth.test.source.coop");
  await expect(getApiSession(request(`Bearer ${token}`, "GET", "acme--catalog"))).rejects.toThrow(
    "Source-Account",
  );
  expect(authenticateWithOryAccessToken).not.toHaveBeenCalled();
});

test("Source-Account beside a proxy assertion is refused, not ignored", async () => {
  const token = jwt("https://data.test.source.coop");
  await expect(getApiSession(request(`Bearer ${token}`, "GET", "acme--catalog"))).rejects.toThrow(
    "Source-Account",
  );
  expect(authenticateWithOidcToken).not.toHaveBeenCalled();
});
