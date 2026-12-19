# Shipped

Planning that computes status from what merged and shipped. A Next.js web app, a worker and a
Postgres database, all from one image. The same code runs the shared hosted service
(app.shipped.now, many customers, `SHIPPED_MODE=hosted`) and a customer's own self-hosted copy.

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

## Organizations and tenancy

One database holds many organizations. A person can belong to several and switches between
them from the menu at the top left, like Slack workspaces.

- URLs carry the organization: `app.shipped.now/acme/features/ACM-142`. Every page and server
  action under `/[org]` checks that the signed-in person is a member (`lib/org.ts`); anyone else
  gets a 404, whether or not the organization exists. Slugs are chosen at creation, can't change,
  and can't shadow app routes (`RESERVED_SLUGS`).
- `member` holds who belongs where and as what (admin or member). `user.role = "admin"` means a
  platform admin, who runs the instance; it gives no access to an organization's data.
- Row-level security is the backstop. Every tenant table has a `tenant_isolation` policy, forced
  on the table owner too. Planning code runs inside `withOrg(scope, …)`, which sets `app.org_id`
  for the transaction; a query outside it sees no tenant rows, and one that forgets its
  `organization_id` filter still sees only its own organization. `asSystem(…)` lifts the policies
  for the few paths that must cross organizations (creating one, the switcher, invitation tokens,
  webhook intake); keep each use small.
- Superusers and `BYPASSRLS` roles skip the policies. On Fly the app connects as `schema_admin`,
  which has neither. Locally, `pnpm db:up` creates an ordinary `shipped_app` role and database
  for the app; tests create each database owned by an ordinary role. `packages/planning/src/tenancy.test.ts`
  checks isolation.
- Who may create an organization (`lib/onboarding.ts`): self-hosted, platform admins. Hosted,
  one organization per company email domain: the first person to sign up from acme.com creates
  Acme and is its admin (no code needed). Later colleagues join it as members on their own once
  their email is confirmed, unless Acme's admins switch to invitation only (Admin →
  Organization); someone an admin removed only comes back by invitation. Organization
  deletion cascades through `organization_id` on every table.

## Work email

Hosted sign-up refuses free and disposable providers: the `free-email-domains` list (about
35,000 domains) plus master admins' own block and allow rules (`email_domain_rule`). The check
runs on Better Auth's `/sign-up/email` endpoint itself, not only in the form. Invitations skip
it, so an admin can bring in a contractor's gmail address.

## Master admin area

Every organization and login, for the people who run Shipped: overview, organizations
(suspend, reactivate, delete), users (ban, sign out everywhere, "Sign in as"), master admins,
email domain rules, an activity log (`platform_audit`, kept after deletions) and instance status.

- Master admins are platform admins (`user.role = "admin"`). The first is created at `/setup`
  on the admin host with `SHIPPED_SETUP_CODE`; setup closes once one exists. They add others
  by email.
- With `PLATFORM_ADMIN_HOST` set (admin.shipped.now), the proxy serves `app/platform` at that
  host's root and nothing else there but sign-in and password reset; `/platform` is a 404 on
  the app. The admin host has its own session cookie. Without the variable, it's `/platform`.
- "Sign in as": the admin host makes a one-time code (hashed, one minute) and sends the browser
  to the app's `/api/impersonate`, which trades it for a session marked `impersonated_by`,
  lasting at most an hour. The app shows a banner with Stop. Master admins and banned users
  can't be impersonated.
- Suspended organizations show members a notice; their data stays, and joining by domain stops.

## Email

Postmark sends everything (`@shipped/email`): email confirmation, password reset and invitations.
With `POSTMARK_SERVER_TOKEN` set, Shipped uses it; in development without a token, emails are
printed to the server log, links included; in production without one, nothing that needs email
is offered.

- Hosted (`SHIPPED_MODE=hosted`) with email: anyone with a work address can sign up at
  `/sign-up`, and must confirm it before they can sign in. The confirmation link signs them in,
  and they join their company's organization or create it (see Tenancy). Accounts made by setup or by accepting an invitation
  count as confirmed.
- "Forgot your password?" appears wherever email works. Reset links last an hour, and the answer
  is the same whether or not the address has an account.
- Invitations are emailed when possible; the admin always gets the link too.
- Sign-up, reset and resend are limited to 3 a minute per address.

| Variable                | What it is                                                                                   |
| ----------------------- | -------------------------------------------------------------------------------------------- |
| `POSTMARK_SERVER_TOKEN` | Server API token of the Postmark server. Secret.                                             |
| `EMAIL_FROM`            | Optional. Default `Shipped <no-reply@shipped.now>`; its domain must be verified in Postmark. |

## Sign-in

Local email and password, through Better Auth. Entra SSO comes later as a second method.

- Public sign-up exists only when hosted with email (see Email). Self-hosted, on an empty
  instance `/sign-in` sends you to `/setup`, which creates the first platform admin and signs
  them in; they then create the first organization. Hosted, setup creates the master admin, on
  the admin host. Setup needs the `SHIPPED_SETUP_CODE` secret, so a stranger who finds the
  instance first cannot claim it. Without that variable, setup is closed.
- Everyone else joins an organization by invitation. An organization admin creates a link at
  Admin → Team (or in the first-run steps) and sends it themselves; there is no email delivery
  yet. The link works once, expires after 7 days, and is replaced if the same address is invited
  again. Only a SHA-256 hash of the token is stored. Someone new chooses a password (at least 12
  characters) and is signed in; someone who already has a login signs in first, then joins, so a
  link alone can never attach an existing account.
- Organization admins change roles and remove people at Admin → Team. Removing someone takes
  away that organization only; their login and other organizations stay. Each organization keeps
  at least one admin. Master admins can set a password by hand on the Instance page.
- Sign-in is limited to 5 attempts a minute per address. Limits are stored in Postgres, so they
  hold across machines.
- `proxy.ts` only redirects requests that have no session cookie. Every page and server action
  still checks the session itself.

| Variable                      | What it is                                                                                                            |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `BETTER_AUTH_URL`             | Public origin, for example `https://shipped-test.fly.dev`                                                             |
| `BETTER_AUTH_SECRET`          | Signs session cookies. `openssl rand -base64 32`                                                                      |
| `SHIPPED_SETUP_CODE`          | One-time code to create the first admin. `openssl rand -hex 16`                                                       |
| `BETTER_AUTH_TRUSTED_ORIGINS` | Optional. Extra origins, comma separated, where sign-in also works. The instance's `<app>.fly.dev` is always trusted. |
| `PLATFORM_ADMIN_HOST`         | Optional. Hostname of the master admin area, like `admin.shipped.now`. Trusted for sign-in automatically.             |

## Planning data

Goals, initiatives, features, releases, dependencies and product groups (PLN-1, PLN-2). Every
read and write goes through `@shipped/planning`, which the MCP tools will call too.

- After an organization is created, `/<org>/welcome` walks its admin through setup one question
  per screen: product groups (at least one), the team, goals and the first initiative, then a
  summary. Until an admin presses Finish, admins land on `/welcome` and see a "Finish setup" link.
- Admins can rename goals (to Objectives, Outcomes, OKRs…) under Admin → Organization. The label
  is stored in `organization.settings` and used across the UI; keys and the API keep fixed names.
- Feature keys are `<prefix>-<number>`, like `SHP-142`; initiative keys are `<prefix>-I<number>`.
  Keys carry no product group, because features move between groups, and never change. The
  prefix is made from the organization name (Palouse gives PAL) and can change under Admin →
  Organization until the first key is issued. See
  [docs/decisions/0001-feature-keys.md](docs/decisions/0001-feature-keys.md).
- Nothing is deleted. Items are archived and stay readable; dependencies are the exception and
  can be removed.
- Every write carries the version it read, so an edit made on a stale page is refused instead
  of overwriting someone else's change.
- Every write lands in `audit_log` with who made it and through which client (ADM-3). Each item's
  page shows its history.
- Until per-group roles exist (ADM-2), any member can edit their organization's planning data;
  only organization admins manage the organization, its people and product groups. The check lives in `assertCanEditPlanning`.

## GitHub

Each instance has its own GitHub App, created from **Admin, GitHub** in a few clicks through
GitHub's manifest flow; [docs/setup/github-app.md](docs/setup/github-app.md) walks through it.

- The app is read-only. Its ID, private key and secrets live in `github_app`, encrypted with
  AES-256-GCM under `SHIPPED_SECRETS_KEY`, or a key derived from `BETTER_AUTH_SECRET` when that
  is not set. Rotating the key in use makes them unreadable; see the doc before rotating.
- `POST /api/webhooks/github` verifies the signature, records installations and repositories
  (`source`, `source_scope`, `repo`) and keeps each delivery in `raw_delivery`. Fetching state
  and evidence come later.
- **Sync now** on the same page asks GitHub for every installation and repository, for
  deliveries that were missed.
- The webhook URL is fixed in the app. If the instance's address changes, update it in the app's
  settings on GitHub.

| Variable              | What it is                                                                     |
| --------------------- | ------------------------------------------------------------------------------ |
| `SHIPPED_SECRETS_KEY` | Optional. Encrypts stored secrets. Without it, a key from `BETTER_AUTH_SECRET` |

## Health

- `GET /api/health` says the web process is up. It does not touch the database.
- `GET /api/ready` says the web process can reach the database. Fly routes traffic on it.
- The home page shows the database, the workers that have reported in the last 3 minutes, and
  the running release.

## Deploying to Fly.io

The hosted service is one Fly app and one database for every customer (`shipped-test` today,
with `SHIPPED_MODE=hosted`). A customer who self-hosts on Fly follows the same steps with their
own app, without `SHIPPED_MODE`. One-time setup:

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

The test instance answers at https://app.shipped.now (A and AAAA records at Namecheap pointing
at the app's Fly IPs; `fly certs check app.shipped.now -a shipped-test` shows the certificate),
and still at https://shipped-test.fly.dev. `BETTER_AUTH_URL` is `https://app.shipped.now`, so
invitation links and the GitHub App use that hostname. The master admin area is at
https://admin.shipped.now (`PLATFORM_ADMIN_HOST`; a CNAME to `shipped-test.fly.dev` and
`fly certs add admin.shipped.now -a shipped-test`).

The deploy runs migrations as a release command before any new machine starts. A failed
migration stops the deploy and leaves the old version running.
