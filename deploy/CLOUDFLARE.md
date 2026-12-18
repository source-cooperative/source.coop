# Running source.coop on Cloudflare

The app is a Next.js app built for Workers with
[OpenNext](https://opennext.js.org/cloudflare) (`open-next.config.ts`,
`wrangler.toml`). Storybook is a static Worker (`wrangler.storybook.toml`). AWS
(DynamoDB, assets bucket) stays where it is, managed by CDK.

Cloudflare's git integration ([Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/))
builds and deploys everything except production:

| Worker | wrangler env | Built by | Hostname |
| --- | --- | --- | --- |
| `source-coop-cf` | `cf` | Workers Builds | cf.source.coop (trial, beside the live site) |
| `source-coop-staging` | `staging` | Workers Builds, on push to `main` | staging.source.coop |
| `source-coop-production` | `production` | GitHub Actions, on release (`prod-deploy.yaml`, after CDK) | source.coop |
| `source-coop-ui` | none (`wrangler.storybook.toml`) | Workers Builds, on push to `main` | ui.source.coop |

Production isn't a Workers Builds project because Workers Builds triggers on
branch pushes, not releases, and can't wait for CDK.

## One-time setup

1. **Cloudflare.** `source.coop`'s DNS stays in Route 53. Each Worker hostname
   is served the way the data proxy's `data.source.coop` is: a
   [Cloudflare for SaaS](https://developers.cloudflare.com/cloudflare-for-platforms/cloudflare-for-saas/)
   custom hostname on the `coolnewgeo.com` zone (Business plan, fallback origin
   `fallback.coolnewgeo.com`), a Worker route on that zone (`wrangler.toml`),
   and in Route 53 a CNAME to `coolnewgeo.com` plus the TXT records Cloudflare
   asks for to validate the hostname and its certificate. Add the custom
   hostname (dashboard: coolnewgeo.com → SSL/TLS → Custom Hostnames) before
   the CNAME, so the cutover is the CNAME alone. The apex, `source.coop`, can't
   be a CNAME in Route 53; it needs apex proxying (Cloudflare for SaaS on
   Enterprise) or another answer before production moves. Workers need a paid plan for the bundle size and for build
   concurrency (6 builds on paid, 1 on free; 6,000 build minutes a month on
   paid, 3,000 on free; every PR push runs a full OpenNext build).
2. **R2 cache bucket** per Worker: `npx wrangler r2 bucket create source-coop-cf-next-cache`
   (`-staging-`, `-production-` for the others).
3. **AWS identity.** No AWS secret reaches a Worker. Each Worker's `AWS`
   [federated credential binding](https://developers.cloudflare.com/workers/configuration/federated-credentials/aws/)
   (`wrangler.toml`) assumes `SourceFrontend-CloudflareRuntime-<stage>`, a role
   CDK creates with the DynamoDB and assets-bucket grants the Vercel role had,
   using an OIDC token Cloudflare signs for that Worker; `src/lib/aws.ts` hands
   the AWS SDK's requests to it. The role trusts only the `/federated` issuer
   with `sts:RoleAuthorizedByIdp`, so a token from an `oidc_tokens` binding,
   which Worker code can read, is refused. Once per AWS account (staging and
   production share 417712557820), register the issuer:
   ```sh
   aws iam create-open-id-connect-provider \
     --url https://oidc.cloudflare.com/accounts/<CLOUDFLARE_ACCOUNT_ID>/federated \
     --client-id-list sts.amazonaws.com
   ```
   The trust policy names each Worker by ID, which Cloudflare assigns on first
   deploy (`wrangler deploy` prints it), so deploy the Workers once, then set
   the GitHub environment variables the CDK jobs read: `CLOUDFLARE_ACCOUNT_ID`
   and `CLOUDFLARE_WORKER_IDS` (comma-separated) on `Staging-Infra` (the `cf`
   and `staging` Worker IDs) and `Production-Infra` (the `production` one). CDK
   refuses to deploy without them. Deleting and recreating a Worker changes its
   ID. The staging-data role also trusts those Workers' Previews
   (`worker:<id>:preview:*`); the production role trusts its Worker exactly.
4. **Build key.** Builds have no binding, and Next prerenders the landing page
   against DynamoDB, so builds read with `SourceFrontend-CloudflareBuild-<stage>`,
   an IAM user CDK creates with read-only table grants. After `cdk deploy`,
   create its key outside CloudFormation:
   `aws iam create-access-key --user-name SourceFrontend-CloudflareBuild-dev`.
5. **Worker secrets**, once per Worker (they persist across deploys):
   ```sh
   for s in ORY_PROJECT_API_KEY ORY_OAUTH2_CLIENT_SECRET \
            PROXY_CREDS_COOKIE_KEY CF_ANALYTICS_API_TOKEN; do
     npx wrangler secret put $s --env cf
   done
   ```
   Runtime variables (the non-secret values in `.env.example`: `STAGE`,
   `AWS_REGION`, `NEXT_PUBLIC_S3_ENDPOINT`, `ASSETS_BUCKET`, ...) go in the
   Worker's **Settings → Variables & Secrets**; `keep_vars` stops deploys from
   removing them.
6. **Ory.** Add the Worker's hostnames (`https://cf.source.coop`, and previews'
   `*.workers.dev` hosts you want to log in on) to the project's allowed return
   URLs, CORS origins and the OAuth2 client's redirect URIs
   (`/api/internal/oauth2/callback`), or login won't work there.

## Connecting a Worker to Workers Builds

Dashboard → Workers & Pages → create the Worker from the GitHub repo
(`source-cooperative/source.coop`), then Settings → Builds:

| Setting | `source-coop-cf` | `source-coop-staging` |
| --- | --- | --- |
| Production branch | `main` (set it to the branch under test to trial one) | `main` |
| Build command | `npx opennextjs-cloudflare build` | same |
| Deploy command | `npx opennextjs-cloudflare deploy --env cf` | `... deploy --env staging` |
| Preview builds | on | off, until cutover |
| Preview command | `npx opennextjs-cloudflare populateCache remote --env cf && npx wrangler preview --env cf` | |

Build variables and secrets (build-only, not visible at runtime): the
`NEXT_PUBLIC_*` values, which Next inlines at build time, `ASSETS_BUCKET`,
`ASSETS_DOMAIN`, `AWS_REGION`, `STAGE`, and the build key's `AWS_ACCESS_KEY_ID`
/ `AWS_SECRET_ACCESS_KEY` (step 4). Workers Builds reads the Wrangler version from
`package.json`, and Wrangler needs Node 22.12 or later (`.nvmrc`).

Storybook (`source-coop-ui`): build command `npm run build-storybook`, deploy
command `npx wrangler deploy -c wrangler.storybook.toml`, preview command
`npx wrangler versions upload -c wrangler.storybook.toml`.

For production, set the GitHub `Production` environment's secrets
`CLOUDFLARE_API_TOKEN`, the build key's `AWS_ACCESS_KEY_ID` and
`AWS_SECRET_ACCESS_KEY`, and its
variables `CLOUDFLARE_ACCOUNT_ID`, `AWS_REGION`, `ASSETS_*` and `NEXT_PUBLIC_*`.

## Previewing

- **cf.source.coop.** Push to the `cf` Worker's production branch. To try this
  PR, point that branch setting at the PR's branch. Run it against staging data
  (`STAGE=dev`, staging DynamoDB and data proxy) while it is a trial.
- **Every PR.** With preview builds on, a push to any other branch deploys a
  Worker Preview of it, on staging data, and Cloudflare comments the URL on
  the PR.
- **Locally in workerd.** Copy `.env.example` to `.dev.vars`, then
  `npm run cf:preview` (no AWS there; see Known limits).

A Worker with a federated credential binding gets no Version URLs, so
previews are [Worker Previews](https://developers.cloudflare.com/workers/previews/)
(`wrangler preview`), configured by each environment's `previews` block in
`wrangler.toml`; they inherit nothing from the deployed Worker. Unverified:
that Workers Builds comments a Preview's URL on the PR, and that
`populateCache remote` before `wrangler preview` gives the Preview a warm R2
cache.

## Cutover

A hostname moves when its Route 53 record points at `coolnewgeo.com`; until
then the Worker route on it serves nothing. So: prove `cf.source.coop` first,
then connect staging, add `staging.source.coop` as a custom hostname and switch
its record (and turn preview builds on there and off on `cf`), then settle the
apex and release. Each step is undone by restoring the record. Delete the
Vercel projects afterwards.

## Known limits

- **Build key.** The one standing AWS credential is the build user's key,
  read-only on the tables. Removing it means the build not reading DynamoDB
  (a dynamic landing page) or, for production, assuming a role through GitHub
  OIDC in `prod-deploy.yaml`; Workers Builds has no OIDC of its own.
- **No AWS in local workerd.** `npm run cf:preview` has no `AWS` binding, so
  pages that read DynamoDB fail there; `npm run dev` (Node) uses the SDK's
  default chain as before. Federated credentials are an open beta.
- **No presigned URLs.** The binding can't presign, so profile images upload
  through a server action (`uploadProfileImage`, 6 MB body limit in
  `next.config.js`) instead of straight to S3 from the browser.
- **No CDK ordering for staging.** Workers Builds doesn't wait for the CDK job,
  so a change that needs new IAM grants or tables can deploy before them.
  Production waits (`needs: deploy-cdk`).
- **`revalidatePath`/`revalidateTag` don't purge, and the queue is missing.**
  The cache is R2 behind the regional cache (`open-next.config.ts`), with no tag
  cache or queue, so the ten or so `revalidatePath` calls after mutations don't
  refresh cached pages and time-based revalidation isn't deduplicated.
  [OpenNext's caching guide](https://opennext.js.org/cloudflare/caching)
  recommends `doQueue` plus `d1NextTagCache` (or `doShardedTagCache` at high
  traffic), each with its own binding in `wrangler.toml` per environment, and a
  D1 database for the tag cache. Follow-up.
- **Regional cache needs a route.** The Cache API does nothing on `*.workers.dev`,
  so it only speeds up cf.source.coop and the real hostnames, not preview URLs.
- **Bundle size.** The Worker must fit Cloudflare's size limit (10 MiB
  compressed on the paid plan). Check the `cf:build` output when dependencies
  grow.
- **Tracing.** `@vercel/otel` is removed; Workers Observability is on, with no
  trace propagation to the data proxy.
