# Connect GitHub

Each Shipped instance has its own GitHub App, because the app's webhook URL points at one
instance. Shipped creates the app itself through GitHub's
[app manifest flow](https://docs.github.com/en/apps/sharing-github-apps/registering-a-github-app-from-a-manifest):
an admin clicks through, GitHub shows the app's settings already filled in, and the credentials
come back to Shipped without anyone copying a key.

The app only reads. It never writes to a repository.

## Before you start

- Sign in to the instance as an admin, at its public address (`BETTER_AUTH_URL`, for example
  `https://app.shipped.now`). The flow refuses to start from any other address, because GitHub
  returns to the public one and the browser cookie that protects the flow lives on the host you
  started from.
- The organization is set up (Admin, then Organization).
- In GitHub, you are an owner of the organization that will own the app (ShippedNow for our
  instances), or you use your personal account.
- The instance's webhook URL, `<BETTER_AUTH_URL>/api/webhooks/github`, is reachable from the
  internet. If it is not yet (DNS still propagating), you can create the app anyway and use
  **Sync now** later to pick up what was missed.

## 1. Create the app

1. Open **Admin**, then **GitHub**.
2. Choose the owner: a GitHub organization (type its login, `ShippedNow` by default) or your
   personal account.
3. Keep or change the app name. It must be unique across GitHub, 34 characters at most. If
   GitHub says it is taken, go back and pick another.
4. Click **Continue to GitHub**. GitHub shows the new app's settings; click **Create GitHub App**.
5. GitHub sends you back to Admin, GitHub, which now shows the app.

Shipped stores the app's ID, private key, webhook secret and client secret in the `github_app`
table, encrypted with AES-256-GCM (`apps/web/lib/secrets.ts`). GitHub shows these only once, so
there is nothing to download or keep.

What the app is given:

| Permission    | Access    | Used for                                                             |
| ------------- | --------- | -------------------------------------------------------------------- |
| Metadata      | Read-only | Repository names, renames and transfers                              |
| Contents      | Read-only | Commits, comparing a deploy against a merge, spec files, push events |
| Pull requests | Read-only | Pull requests and their state                                        |
| Deployments   | Read-only | Deployments and deployment statuses                                  |
| Actions       | Read-only | Workflow runs                                                        |

Events: pull request, push, deployment, deployment status, workflow run and repository.
Installation events arrive without subscribing. Nothing at the organization or account level.

## 2. Install it

1. On Admin, GitHub, click **Install on GitHub**.
2. Choose **Only select repositories** and pick the ones Shipped should read, for example
   `ShippedNow/shipped`. Add more later from the same screen.
3. Click **Install**. GitHub returns you to Admin, GitHub.

The installation and its repositories appear under **Installations** once GitHub's
installation event arrives, usually within seconds. If they do not, click **Sync now**: it asks
GitHub directly for every installation and repository.

## How webhooks are handled

`POST /api/webhooks/github` checks `X-Hub-Signature-256` against the stored webhook secret,
records installations and repositories (`source`, `source_scope`, `repo`), keeps the delivery in
`raw_delivery` (a redelivery is stored once), and answers within milliseconds. A `ping` is
answered and not stored. Fetching current state and turning it into evidence is later work.

## When something changes

- **The instance's address changes** (say from `shipped-test.fly.dev` to `app.shipped.now`): the
  webhook URL is fixed in the app. Edit it in the app's settings on GitHub (**General**,
  **Webhook URL**) to `<new address>/api/webhooks/github`. The callback and setup URLs are only
  used while creating and installing; update them too, to be tidy.
- **The encryption key changes**: stored secrets are encrypted with `SHIPPED_SECRETS_KEY`, or a
  key derived from `BETTER_AUTH_SECRET` when that is not set. Rotating the one in use makes the
  stored secrets unreadable. Set `SHIPPED_SECRETS_KEY` to the old `BETTER_AUTH_SECRET` before
  rotating it, or disconnect and connect the app again.
- **Start over**: **Disconnect** on Admin, GitHub forgets the credentials here. Delete the app on
  GitHub too (organization **Settings**, **Developer settings**, **GitHub Apps**), then create
  it again.

## If the flow fails

- _"The code from GitHub had expired"_ or _"its credentials could not be fetched"_: the app was
  created on GitHub but Shipped could not collect its credentials (the code lasts an hour and
  works once). Delete the app on GitHub and start again.
- _"did not match a request from this browser"_: the flow was started in another browser, or
  more than an hour ago. Start again from Admin, GitHub.

## Manual fallback

Only if the manifest flow cannot be used, for example when GitHub Enterprise policy blocks it.
Register the app by hand under the organization's **Settings**, **Developer settings**, **GitHub
Apps**, **New GitHub App**, with the permissions and events above, webhook URL
`<BETTER_AUTH_URL>/api/webhooks/github`, a secret from `openssl rand -hex 32`, and
**Only on this account**. Shipped reads the app from its database, not from environment
variables, so a hand-made app has to be inserted into `github_app` with its secrets encrypted by
`encryptSecret` in `apps/web/lib/secrets.ts`. There is no screen for that yet; ask an engineer.
