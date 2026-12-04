// jest.setup.ts
import { jest } from "@jest/globals";
import { Request, Response, Headers, fetch } from "undici";
import "@testing-library/jest-dom";

// Mock next/navigation
// The package is untransformed ESM. Tests that reach the catalog database use
// setCatalogDb (src/lib/clients/__test-helpers__/d1.ts) and never get here.
jest.mock("@opennextjs/cloudflare", () => ({
  initOpenNextCloudflareForDev: () => {},
  getCloudflareContext: () => {
    throw new Error("No Cloudflare context in tests; use useTestCatalog()");
  },
}));

jest.mock("next/navigation", () => ({
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    prefetch: jest.fn(),
  }),
  usePathname: () => "/",
}));

// @ts-ignore
global.Request = Request;
// @ts-ignore
global.Response = Response;
// @ts-ignore
global.Headers = Headers;
// @ts-ignore
global.fetch = fetch;

// Global mock for @/lib/config - can be overridden in individual test files
jest.mock("@/lib/config", () => ({
  CONFIG: {
    storage: {
      type: "S3",
      endpoint: "http://localhost:9000",
      region: "us-east-1",
      credentials: {
        accessKeyId: "test",
        secretAccessKey: "test",
      },
    },
    environment: {
      isDevelopment: false,
      isTest: true,
      stage: "test",
    },
    auth: {
      api: {
        backendUrl: "http://localhost:4000",
        frontendUrl: "http://localhost:4000",
      },
      accessToken: "test-token",
      oauth2: { audience: "" },
      routes: {
        login: "http://localhost:4000/self-service/login/browser",
        logout: "http://localhost:4000/self-service/logout/browser",
      },
    },
    // 32 zero bytes, base64 — a valid key for the encrypted-cookie helpers.
    proxyCredentialsCookieKey: Buffer.alloc(32).toString("base64"),
    // Unconfigured by default so analytics components no-op in unrelated
    // tests; the analytics client's own tests mock this with real values.
    analytics: { accountId: "", apiToken: "", dataset: "" },
    catalog: {
      pipelineRepository: "source-cooperative/metadata-catalog-pipeline",
      pipelineRepositoryId: "",
    },
  },
}));
