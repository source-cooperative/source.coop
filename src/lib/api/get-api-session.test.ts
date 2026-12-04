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
      oauth2: { issuer: "https://auth.test.source.coop" },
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
jest.mock("./github-oidc", () => ({
  ...jest.requireActual("./github-oidc"),
  verifyPipelineToken: jest.fn(),
}));
jest.mock("./ory-access-token", () => ({
  ...jest.requireActual("./ory-access-token"),
  authenticateWithOryAccessToken: jest.fn(),
}));

import { getServerSession } from "@ory/nextjs/app";
import { getApiSession } from "./utils";
import { authenticateWithOidcToken } from "./oidc";
import { verifyPipelineToken } from "./github-oidc";
import { authenticateWithOryAccessToken } from "./ory-access-token";

/** An unsigned JWT naming `iss`; routing reads the claim, the verifiers check it. */
const jwt = (iss: string) =>
  ["e30", Buffer.from(JSON.stringify({ iss })).toString("base64url"), "sig"].join(".");

const request = (authorization?: string, method = "GET") =>
  new NextRequest("https://test.source.coop/api/v1/products", {
    method,
    headers: authorization ? { Authorization: authorization } : {},
  });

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

test("a configured audience replaces the origin, as on preview deployments", async () => {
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

describe("a GitHub Actions token", () => {
  const github = jwt("https://token.actions.githubusercontent.com");
  const pipeline = { repository: "o/r", actor: "pipeline:github:o/r" };

  test("makes the pipeline's session, for this origin, and writes", async () => {
    (verifyPipelineToken as jest.Mock).mockResolvedValue(pipeline);

    expect(await getApiSession(request(`Bearer ${github}`, "POST"))).toEqual({
      identity_id: null,
      pipeline,
    });
    expect(verifyPipelineToken).toHaveBeenCalledWith(github, "https://test.source.coop");
    expect(authenticateWithOryAccessToken).not.toHaveBeenCalled();
    expect(authenticateWithOidcToken).not.toHaveBeenCalled();
  });

  test("from another repository is no session, and does not fall back to the cookie", async () => {
    (verifyPipelineToken as jest.Mock).mockResolvedValue(null);

    expect(await getApiSession(request(`Bearer ${github}`, "POST"))).toBeNull();
    expect(getServerSession).not.toHaveBeenCalled();
  });
});
