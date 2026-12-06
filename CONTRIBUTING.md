# Contributing

## Branch Strategy

- **`main`** — the primary branch. All feature work is merged here via pull requests.

## Pull Requests

1. **Create a branch** off `main`.
2. **Make your changes.** CI checks (tests and linting) run on every push.
3. **Open a pull request.** All CI checks must pass to merge. PR titles must follow [Conventional Commits](https://www.conventionalcommits.org/) format (enforced by CI). Allowed types:

   `feat`, `fix`, `docs`, `test`, `ci`, `refactor`, `perf`, `chore`, `revert`

4. **Preview deployments.** Cloudflare builds each PR branch as a preview version and comments the URL on the PR. See [deploy/CLOUDFLARE.md](deploy/CLOUDFLARE.md).
5. **Describe UI changes.** A PR that changes the UI links the stories it affects on that branch's Storybook deployment and includes a screenshot of anything visual — the screenshot shows the change in the review itself, and outlives the branch deployment.
6. **Keep the PR current.** The title and description describe the branch as it stands. When a push changes the approach, update them — a stale description is read as the spec, and sends a reviewer looking for code that isn't there.
7. **Get review and merge** into `main`.

## Deployments

Merging to `main` automatically deploys to [staging.source.coop](https://staging.source.coop).

Production deploys to [source.coop](https://source.coop) trigger when a [GitHub Release](https://github.com/source-cooperative/source.coop/releases) is published. [release-please](https://github.com/googleapis/release-please) automatically maintains a release PR — merging it creates the GitHub Release and triggers the production deploy.

## Local Development

See the [README](README.md) for setup instructions (prerequisites, database, environment variables).

## Architecture

### Infrastructure

AWS infrastructure is managed with [CDK](https://aws.amazon.com/cdk/) in the `deploy/` directory (DynamoDB, S3, CloudFront, IAM). [Cloudflare Workers](https://workers.cloudflare.com) hosts the Next.js frontend and API, built with [OpenNext](https://opennext.js.org/cloudflare). Staging and production deploy CDK and Cloudflare separately; see [deploy/CLOUDFLARE.md](deploy/CLOUDFLARE.md).

CDK is run alongside other deployment workflows via GitHub Actions (see `.github/workflows/`), following the same deployment patterns (with the exception of preview deployments which are not supported).

> [!WARNING]
> CDK can only apply one DynamoDB index change per deployment. If you need to add multiple indexes, split them across separate deployments.

### Database

Two stores hold the data. Products, their mirrors and tags (the keyword vocabulary) live in the catalog, a Cloudflare D1 database bound as `CATALOG_DB`; its schema is the migrations in `db/d1/migrations/`, and [deploy/CLOUDFLARE.md](deploy/CLOUDFLARE.md) says how to create, migrate and load it. Everything else (accounts, memberships, data connections, trusts, keys) is in DynamoDB; production runs in `us-west-2`, staging in `us-east-1`. Table clients for both live in `src/lib/clients/database/` and are the standard way to interact with the database; the D1 ones go through `src/lib/clients/d1.ts`, whose `transact` applies writes all or none. A change to the catalog schema is a new numbered migration, tested in `db/d1/migrations/migrations.test.ts`. Seed data for local development lives in `fixtures/`.

### Authentication

Authentication is handled by [Ory](https://www.ory.sh/). In production, auth pages are served from `auth.source.coop` (a legacy artifact kept to avoid users needing to re-register passkeys). In dev, staging, and preview deployments, Ory middleware serves auth pages directly. Ory identities are linked to internal accounts via the `identity_id` field on the accounts DynamoDB table — on login, the Ory session's identity ID is used to look up the corresponding internal account. Session logic lives in `src/lib/api/utils.ts`.

### Authorization

A single file — `src/lib/api/authz.ts` — manages all permission checks via `isAuthorized(session, resource, action)`. It uses pattern matching (`ts-pattern`) to enforce role-based access control. It is important that this file maintain complete test coverage.

### Data Storage

Repository data is served through an S3-compliant data proxy at `data.source.coop`. Individual file previews (maps, tables, images, 3D models, etc.) are rendered in iframes using standalone viewer apps hosted on GitHub Pages. The S3 endpoint is configured via `NEXT_PUBLIC_S3_ENDPOINT`. User assets (profile images, etc.) are stored in a dedicated S3 bucket fronted by CloudFront, configured via `ASSETS_BUCKET` and `ASSETS_DOMAIN` in `src/lib/config.ts`.

## Code Conventions

### Environment Variables

Environment variables should only be accessed directly in `src/lib/config.ts`. Everything else imports from `CONFIG`.

### Logging

Use `LOGGER` from `src/lib/logging.ts` — not `console.log`. Debug logs are suppressed in production.

A call to DynamoDB or Ory that takes 250ms or more logs a `WARN slow_call` line with a `label` (`ddb` or `ory`), `ms`, and for `ddb` the `command` and whether the read was a cache `hit` (a slow hit waited on another caller's query) or `miss`. To find out why a request was slow, search the host's logs for `slow_call` around its timestamp; several slow requests with the same label point at a shared dependency.

### Types

All data types are defined in `src/types/` using [Zod](https://zod.dev/) schemas, with TypeScript types inferred via `z.infer`. Zod is also used for server action input validation.

### Testing

Run tests with `npm test`.

### UI

[Radix UI](https://www.radix-ui.com/) is the component library. Components are organized into `src/components/core/` (reusable primitives), `src/components/display/` (formatting), `src/components/layout/` (page structure), and `src/components/features/` (domain-specific). Forms use `src/components/core/DynamicForm.tsx` with Next.js server actions.

### Storybook

Stories live beside their components as `*.stories.tsx` and are published at [ui.source.coop](https://ui.source.coop); each branch also gets its own deployment. Run it locally with `npm run storybook`.

UI changes carry their stories with them — a new component gets stories, a changed one gets them updated, a removed one gets them deleted. The JSDoc above a story file's `meta` and above each story export is published prose, not a code comment.

### Server Actions & API Routes

Both are adapters over one operation in `src/lib/operations/`, which parses the input, applies the rules and checks permissions with `isAuthorized()`. Server actions (`src/lib/actions/`) handle form submissions and return `FormState` objects; API routes (`src/app/api/v1/`) return JSON and document themselves in the generated reference at `/api/docs`. See [API.md](API.md) for the conventions an endpoint follows.
