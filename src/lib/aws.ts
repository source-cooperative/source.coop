import type { HttpHandler, HttpRequest } from "@smithy/protocol-http";

/**
 * The current request's bindings. OpenNext's worker entry keeps them on this
 * global (what `getCloudflareContext()` reads); reading it directly keeps
 * OpenNext's ESM-only entry point out of Jest.
 */
function requestEnv(): { AWS?: AwsCredentialBinding } | undefined {
  return (globalThis as Record<symbol, { env?: object } | undefined>)[
    Symbol.for("__cloudflare-context__")
  ]?.env;
}

/** The Worker's `AWS` federated credential binding (see wrangler.toml). */
interface AwsCredentialBinding {
  handle(request: HttpRequest): ReturnType<HttpHandler["handle"]>;
}

/**
 * AWS SDK client options for the frontend's own AWS identity (DynamoDB and the
 * assets bucket).
 *
 * In the Worker, requests go through the `AWS` federated credential binding:
 * Cloudflare exchanges the Worker's OIDC token for a short-lived session of
 * the stage's IAM role and re-signs each request outside the Worker, so the
 * credentials here are placeholders and no AWS secret exists. Elsewhere (the
 * Next build, `next dev`, Jest) the SDK's default credential chain applies.
 *
 * The binding is read per request because OpenNext scopes `env` to the
 * request; a client built at module scope still works.
 */
export const awsClientConfig =
  globalThis.navigator?.userAgent === "Cloudflare-Workers"
    ? {
        credentials: { accessKeyId: "binding", secretAccessKey: "binding" },
        requestHandler: {
          handle: (request: HttpRequest) => {
            const aws = requestEnv()?.AWS;
            if (!aws) {
              throw new Error(
                "No AWS binding: declare federated_credentials in this wrangler.toml environment",
              );
            }
            // Spread into a plain object so it can cross the binding's RPC boundary.
            return aws.handle({ ...request } as HttpRequest);
          },
        },
      }
    : {};
