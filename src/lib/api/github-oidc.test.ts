/** @jest-environment node */
import { SignJWT, generateKeyPair } from "jose";
import { CONFIG } from "@/lib/config";
import { isGithubActionsToken, verifyPipelineToken } from "./github-oidc";

jest.mock("@/lib/logging", () => ({
  LOGGER: { warn: jest.fn(), debug: jest.fn(), info: jest.fn(), error: jest.fn() },
}));

const ISS = "https://token.actions.githubusercontent.com";
const AUD = "https://source.coop";
const REPO = "source-cooperative/metadata-catalog-pipeline";

let key: { privateKey: CryptoKey; publicKey: CryptoKey };
let other: { privateKey: CryptoKey; publicKey: CryptoKey };
beforeAll(async () => {
  key = await generateKeyPair("RS256");
  other = await generateKeyPair("RS256");
});

const mint = (
  claims: Record<string, unknown> = {},
  o: { iss?: string; aud?: string; exp?: string; key?: CryptoKey } = {}
) =>
  new SignJWT({ repository: REPO, repository_id: "42", ...claims })
    .setProtectedHeader({ alg: "RS256" })
    .setIssuer(o.iss ?? ISS)
    .setAudience(o.aud ?? AUD)
    .setIssuedAt()
    .setExpirationTime(o.exp ?? "5m")
    .sign(o.key ?? key.privateKey);

const verify = (token: string) => verifyPipelineToken(token, AUD, key.publicKey);

afterEach(() => {
  CONFIG.catalog.pipelineRepositoryId = "";
});

test("accepts a token GitHub minted for the pipeline repository", async () => {
  expect(await verify(await mint())).toEqual({
    repository: REPO,
    actor: `pipeline:github:${REPO}`,
  });
});

test("accepts any ref of the repository", async () => {
  expect(await verify(await mint({ sub: `repo:${REPO}:ref:refs/heads/feature` }))).not.toBeNull();
});

test.each([
  ["another repository", { repository: "evil/metadata-catalog-pipeline" }],
  ["a repository whose name only starts the same", { repository: `${REPO}-fork` }],
  ["a different case", { repository: REPO.toUpperCase() }],
  ["no repository", { repository: undefined }],
])("refuses a token for %s", async (_, claims) => {
  expect(await verify(await mint(claims))).toBeNull();
});

test("holds the repository to its id when one is configured", async () => {
  CONFIG.catalog.pipelineRepositoryId = "42";
  expect(await verify(await mint())).not.toBeNull();
  expect(await verify(await mint({ repository_id: "43" }))).toBeNull();
});

test("refuses a token another key signed, for another audience or issuer, or expired", async () => {
  expect(await verify(await mint({}, { key: other.privateKey }))).toBeNull();
  expect(await verify(await mint({}, { aud: "https://evil.example" }))).toBeNull();
  expect(await verify(await mint({}, { iss: "https://evil.example" }))).toBeNull();
  expect(await verify(await mint({}, { exp: "-1m" }))).toBeNull();
});

test("recognizes GitHub's tokens by issuer, without trusting them", async () => {
  expect(isGithubActionsToken(await mint({}, { key: other.privateKey }))).toBe(true);
  expect(isGithubActionsToken(await mint({}, { iss: "https://evil.example" }))).toBe(false);
  expect(isGithubActionsToken("not a jwt")).toBe(false);
});
