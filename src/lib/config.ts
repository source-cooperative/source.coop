import type { StorageConfig } from "@/types/storage";

const region = process.env.AWS_REGION || "us-east-1";

// In dev, we use middleware to serve auth pages.
// In production, we use auth.source.coop to serve auth pages.
const frontendUrl = process.env.NEXT_PUBLIC_ORY_UI_URL || "";

export const CONFIG = {
  // Object storage configuration
  storage: {
    type: "S3",
    endpoint: process.env.NEXT_PUBLIC_S3_ENDPOINT,
    region: "us-east-1",
  } as StorageConfig,

  // Assets (profile images, etc.) configuration
  assets: {
    bucket: process.env.ASSETS_BUCKET,
    domain: process.env.ASSETS_DOMAIN,
    region: region,
  },

  // DynamoDB configuration
  database: {
    endpoint:
      process.env.DYNAMODB_ENDPOINT ||
      `https://dynamodb.${region}.amazonaws.com`,
    region,
    // Credentials come from the SDK's default chain: AWS_ACCESS_KEY_ID and
    // AWS_SECRET_ACCESS_KEY as Worker secrets in deployment.
  },

  // Encryption key (base64, decoding to 32 bytes) for the per-user
  // proxy-credentials cookie (`sc_proxy_creds`).
  proxyCredentialsCookieKey: process.env.PROXY_CREDS_COOKIE_KEY || "",

  // Ory.sh configuration
  auth: {
    api: {
      backendUrl: process.env.NEXT_PUBLIC_ORY_SDK_URL,
      frontendUrl,
    },
    accessToken: process.env.ORY_PROJECT_API_KEY || "",

    oauth2: {
      // Ory's OAuth2 issuer, which signs the access tokens the API accepts
      // (see src/lib/api/ory-access-token.ts). Each deployment's SDK URL is its
      // project's issuer domain.
      issuer: process.env.NEXT_PUBLIC_ORY_SDK_URL || "",
      // The audience the API's bearer tokens must name; unset, the request's
      // own origin. Preview deployments set it to staging's origin, so a staging
      // CLI login works on every preview. That grants previews nothing: they
      // already run with staging's credentials.
      audience: process.env.API_AUDIENCE || "",
      clientId: process.env.ORY_OAUTH2_CLIENT_ID || "",
      clientSecret: process.env.ORY_OAUTH2_CLIENT_SECRET || "",
      // Virtual redirect_uri for the headless OAuth2 flow. Hydra validates it
      // against the client's registered URIs and the token exchange echoes it,
      // but the flow is fully server-side (see getOryIdToken) — this URL is never
      // navigated and no route serves it. Must stay byte-identical to the URI
      // registered on every Ory OAuth2 client we use.
      redirectUri: "https://source.coop",
    },

    routes: {
      // https://www.ory.sh/docs/reference/api#tag/frontend/operation/createBrowserLoginFlow
      login: `${frontendUrl}/self-service/login/browser`,
      // https://www.ory.sh/docs/reference/api#tag/frontend/operation/createBrowserLogoutFlow
      logout: `${frontendUrl}/self-service/logout/browser`,
    },
  },

  // Cloudflare Analytics Engine — request analytics written by the data proxy.
  // All three must be set for analytics UI to appear; otherwise it hides itself.
  analytics: {
    accountId: process.env.CF_ANALYTICS_ACCOUNT_ID || "",
    apiToken: process.env.CF_ANALYTICS_API_TOKEN || "",
    dataset: process.env.CF_ANALYTICS_DATASET || "",
  },

  // The one GitHub repository whose Actions may write suggestions and
  // observations as a pipeline, by its OIDC token (src/lib/api/github-oidc.ts).
  // Set CATALOG_PIPELINE_REPOSITORY_ID as well to hold it to the repository
  // itself rather than whoever later takes its name.
  catalog: {
    pipelineRepository:
      process.env.CATALOG_PIPELINE_REPOSITORY ||
      "source-cooperative/metadata-catalog-pipeline",
    pipelineRepositoryId: process.env.CATALOG_PIPELINE_REPOSITORY_ID || "",
  },

  // Location WebSocket for live globe
  locationWs: {
    url: process.env.NEXT_PUBLIC_LOCATION_WS_URL,
  },

  // Google configuration
  google: {
    siteVerification: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || "",
  },

  // Environment configuration
  environment: {
    // Local development only — every deployed environment sets
    // NODE_ENV=production. Use isProduction to distinguish prod from staging.
    isDevelopment: process.env.NODE_ENV === "development",
    isProduction: (process.env.STAGE || "dev") === "prod",
    isTest: process.env.NODE_ENV === "test",
    stage: process.env.STAGE || "dev",
  },
} as const;
