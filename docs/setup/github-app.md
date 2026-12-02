# Create the GitHub App for an instance

Each Shipped instance has its own GitHub App, because the app's webhook URL points at one
instance. These steps create the one for the test instance, `shipped-test`. Follow them in the
GitHub web UI while signed in as an owner of the ShippedNow organization.

The app only reads. It never writes to a repository.

## 1. Generate a webhook secret

On your machine:

```sh
openssl rand -hex 32
```

Keep the output for step 2 and step 5. Do not paste it into chat or commit it.

## 2. Register the app

1. Click your profile picture, then **Your organizations**, then **Settings** next to
   ShippedNow.
2. In the left sidebar, click **Developer settings**, then **GitHub Apps**, then
   **New GitHub App**.
3. Fill in the form:

| Field                                                  | Value                                                                                         |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| GitHub App name                                        | `Shipped Test` (34 characters at most, unique across GitHub; if taken, use `ShippedNow Test`) |
| Description                                            | `Reads pull requests, commits and deployments for Shipped.`                                   |
| Homepage URL                                           | `https://www.shipped.now`                                                                     |
| Callback URL                                           | Leave empty                                                                                   |
| Expire user authorization tokens                       | Leave as is (Shipped does not use user tokens)                                                |
| Request user authorization (OAuth) during installation | Unchecked                                                                                     |
| Enable Device Flow                                     | Unchecked                                                                                     |
| Setup URL                                              | Leave empty                                                                                   |
| Webhook: Active                                        | Checked                                                                                       |
| Webhook URL                                            | `https://shipped-test.fly.dev/api/webhooks/github`                                            |
| Webhook secret                                         | The value from step 1                                                                         |
| SSL verification                                       | Enabled                                                                                       |

4. Under **Permissions**, open **Repository permissions** and set these. Leave everything
   else, including all organization and account permissions, at **No access**.

| Permission    | Access                                  | Used for                                                             |
| ------------- | --------------------------------------- | -------------------------------------------------------------------- |
| Metadata      | Read-only (GitHub selects this for you) | Repository names, renames and transfers                              |
| Contents      | Read-only                               | Commits, comparing a deploy against a merge, spec files, push events |
| Pull requests | Read-only                               | Pull requests and their state                                        |
| Deployments   | Read-only                               | Deployments and deployment statuses                                  |
| Actions       | Read-only                               | Workflow runs                                                        |

5. Under **Subscribe to events**, check these. Each appears only after its permission above
   is set.

| Event             | Needs         |
| ----------------- | ------------- |
| Pull request      | Pull requests |
| Push              | Contents      |
| Deployment        | Deployments   |
| Deployment status | Deployments   |
| Workflow run      | Actions       |
| Repository        | Metadata      |

Installation events arrive without subscribing.

6. Under **Where can this GitHub App be installed?**, choose **Only on this account**.
7. Click **Create GitHub App**.

## 3. Note the IDs

The app's settings page (**General**) shows the **App ID** and the **Client ID**. Note both.

## 4. Generate a private key

1. On the same page, under **Private keys**, click **Generate a private key**. (In GitHub's
   newer layout this is under **Credentials**, then **Key pairs**, then **New key**.)
2. A `.pem` file downloads. Keep it out of the repo; `~/Downloads` is fine until step 5.

## 5. Store the credentials on the instance

From the repo root, with the values from steps 1, 3 and 4:

```sh
fly secrets set --app shipped-test --stage \
  GITHUB_APP_ID=<app id> \
  GITHUB_APP_CLIENT_ID=<client id> \
  GITHUB_WEBHOOK_SECRET=<secret from step 1> \
  GITHUB_APP_PRIVATE_KEY="$(cat ~/Downloads/<file>.pem)"
```

`--stage` stores them without restarting the app; the next deploy picks them up. Then delete
the `.pem` file, or move it into your password manager. A lost key is replaced by generating a
new one and deleting the old one in the app settings.

For local development, add the same four variables to `.env`. For the private key in `.env`,
put the whole PEM on one line with `\n` in place of each line break.

## 6. Install the app

1. On the app's settings page, click **Install App**, then **Install** next to ShippedNow.
2. Choose **Only select repositories** and pick `ShippedNow/shipped`. Add more later from the
   same screen.
3. Click **Install**.

The browser ends on the installation's settings page. The number at the end of its URL is the
installation ID. Shipped finds it on its own from the installation event, so you do not need
to copy it.

## What to expect until the connector ships

GitHub sends a ping to the webhook URL when the app is created, and an installation event when
it is installed. Until the GitHub connector is deployed, that URL returns 404 and those
deliveries show as failed under **Advanced** in the app settings. That is harmless. GitHub
does not retry on its own; Shipped reconciles by listing repositories when the connector
starts.
