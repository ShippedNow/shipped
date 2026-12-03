# Shipped

Planning that computes status from what merged and shipped. One instance per customer:
a Next.js web app, a worker and a Postgres database, all from one image.

## Layout

| Path                | What it is                                                                       |
| ------------------- | -------------------------------------------------------------------------------- |
| `apps/web`          | Next.js app: UI, API routes, health checks. Later the MCP endpoint and webhooks. |
| `apps/worker`       | Background jobs on pg-boss.                                                      |
| `packages/auth`     | Better Auth setup, password rules and first-admin setup.                         |
| `packages/core`     | Domain types and pure logic. No I/O.                                             |
| `packages/db`       | Drizzle schema, migrations and the database client.                              |
| `packages/planning` | Planning data: the one write path for the web app and, later, MCP tools.         |
| `packages/ui`       | Keel design tokens, component classes and React components.                      |
| `deploy/compose`    | Postgres 18 for local development.                                               |
| `deploy/fly`        | Fly.io config and deploy script, shared by every instance.                       |

## Local development

Needs Node 26 (the current LTS), pnpm 12 and Docker. Install pnpm with
`npm install -g pnpm@12`; Node 26 no longer ships corepack.

pnpm 12 is strict by default, and this repo keeps it that way:

- A package version must be at least a day old before it installs. A brand-new release fails
  the install until then; do not add exceptions without a reason.
- Only packages listed under `allowBuilds` in `pnpm-workspace.yaml` may run install scripts.
- drizzle-kit ships agent skills; `permissions` in `pnpm-workspace.yaml` denies installing them.

```sh
pnpm install
cp .env.example .env
pnpm db:up        # Postgres 18 on localhost:54329
pnpm db:migrate
pnpm dev          # web on http://localhost:3000, plus the worker
```

| Command                     | What it does                                                      |
| --------------------------- | ----------------------------------------------------------------- |
| `pnpm lint` / `pnpm format` | Biome check, and check with fixes                                 |
| `pnpm typecheck`            | TypeScript across all packages                                    |
| `pnpm test`                 | Vitest                                                            |
| `pnpm build`                | Build the web app, worker bundle and migration bundle             |
| `pnpm db:generate`          | Write a migration from schema changes in `packages/db/src/schema` |
| `pnpm db:migrate`           | Apply migrations                                                  |

## Database

- `DATABASE_URL` is the pooled URL, used by the web app.
- `DATABASE_URL_DIRECT` is the direct URL, used by migrations and the worker. It falls back to
  `DATABASE_URL`. On Fly Managed Postgres the pooled URL goes through PgBouncer, which the
  worker's queue cannot use.
- Tables are declared with camelCase keys and stored in snake_case. Primary keys use
  `uuidv7()`, which needs Postgres 18.
- Change the schema, run `pnpm db:generate`, and commit the generated folder. CI fails if the
  schema and the migrations disagree.

## Sign-in

Local email and password, through Better Auth. Entra SSO comes later as a second method.

- There is no self sign-up. On an empty instance, `/sign-in` sends you to `/setup`, which
  creates the first admin. Setup needs the `SHIPPED_SETUP_CODE` secret, so a stranger who finds
  the instance first cannot claim it. Without that variable, setup is closed.
- Admins add people and set passwords at `/admin/users`. Passwords are at least 12 characters.
  Setting a password signs that person out everywhere. There is no email reset yet.
- Sign-in is limited to 5 attempts a minute per address. Limits are stored in Postgres, so they
  hold across machines.
- `proxy.ts` only redirects requests that have no session cookie. Every page and server action
  still checks the session itself.

| Variable             | What it is                                                      |
| -------------------- | --------------------------------------------------------------- |
| `BETTER_AUTH_URL`    | Public origin, for example `https://shipped-test.fly.dev`       |
| `BETTER_AUTH_SECRET` | Signs session cookies. `openssl rand -base64 32`                |
| `SHIPPED_SETUP_CODE` | One-time code to create the first admin. `openssl rand -hex 16` |

## Planning data

Goals, initiatives, features, releases, dependencies and product groups (PLN-1, PLN-2). Every
read and write goes through `@shipped/planning`, which the MCP tools will call too.

- After the first admin signs in, they set up the organization: a name and the feature key
  prefix. Then they add product groups under Admin.
- Feature keys are `<prefix>-<number>`, like `SHP-142`; initiative keys are `<prefix>-I<number>`.
  Keys carry no product group, because features move between groups, and never change. The
  prefix can change until the first key is issued. See
  [docs/decisions/0001-feature-keys.md](docs/decisions/0001-feature-keys.md).
- Nothing is deleted. Items are archived and stay readable; dependencies are the exception and
  can be removed.
- Every write carries the version it read, so an edit made on a stale page is refused instead
  of overwriting someone else's change.
- Every write lands in `audit_log` with who made it and through which client (ADM-3). Each item's
  page shows its history.
- Until per-group roles exist (ADM-2), any signed-in person can edit planning data; only admins
  manage the organization and product groups. The check lives in `assertCanEditPlanning`.

## GitHub

[docs/setup/github-app.md](docs/setup/github-app.md) creates the GitHub App an instance uses.

## Health

- `GET /api/health` says the web process is up. It does not touch the database.
- `GET /api/ready` says the web process can reach the database. Fly routes traffic on it.
- The home page shows the database, the workers that have reported in the last 3 minutes, and
  the running release.

## Deploying to Fly.io

Each instance is its own Fly app with its own database. One-time setup for an instance:

```sh
fly apps create <app> --org <org>
fly secrets set --app <app> --stage DATABASE_URL=<pooled url> DATABASE_URL_DIRECT=<direct url> \
  BETTER_AUTH_URL=https://<app>.fly.dev BETTER_AUTH_SECRET=$(openssl rand -base64 32) \
  SHIPPED_SETUP_CODE=<a code you keep somewhere safe; openssl rand -hex 16>
```

Then, for every deploy:

```sh
deploy/fly/deploy.sh <app>
```

The test instance is `shipped-test` in the `shippednow` org, at https://shipped-test.fly.dev,
with the Managed Postgres cluster `shipped-test-db` (Developer plan) in `sjc`. Managed Postgres
is not offered in `sea`. The Developer plan allows 20 connections and has no PgBouncer, so
deploy it with a smaller web pool and one machine per process:

```sh
deploy/fly/deploy.sh shipped-test --ha=false --env DATABASE_POOL_MAX=5
```

The deploy runs migrations as a release command before any new machine starts. A failed
migration stops the deploy and leaves the old version running.
