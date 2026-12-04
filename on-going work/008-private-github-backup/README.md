# 008 · Private GitHub backups for browser solo (staging)

Not connected to a live GitHub App or backup portal yet. The existing
browser preview, offline play, Windows host, stable source and saves are
unchanged. The browser build omits Connect GitHub unless configured with
an HTTPS backup portal.

## One-time setup for the project owner

1. Create an HTTPS Cloudflare Worker named **new-age-nights-backup** (or
   choose another trusted Worker hostname). Note its exact URL.
2. In [GitHub → Developer settings → New GitHub App](https://github.com/settings/apps/new),
   create **New Age Nights Save Backup**. Set the homepage to the Worker URL
   and the callback to that URL plus `/oauth/callback`. Turn off the webhook.
   Grant **Repository permissions → Contents → Read and write**. Leave other
   permissions alone; GitHub includes read-only Metadata. Enable expiring
   user tokens. Allow installs on any account for the public launch; for the
   first test, use only the project owner's account and a disposable private repo.
3. Copy `wrangler.example.toml` to `wrangler.toml` locally. Fill in
   `PORTAL_ORIGIN`, `GITHUB_APP_SLUG` and the app's **Client ID**.
   Set the GitHub **Client Secret** as `GITHUB_CLIENT_SECRET` using the
   Worker secret settings. Add `SESSION_KEY` as a Worker secret: generate
   32 random bytes encoded as base64url (for example,
   `node -p "require('node:crypto').randomBytes(32).toString('base64url')"`).
   Never paste either secret in chat or commit them to GitHub.
4. Deploy the Worker bundle from this folder with Wrangler. The owner
   installs the app on one disposable private repo initialized with a README.
   Verify authorize → backup → restore against that repo before enabling
   for players. Do not point the app at the public game source repo.

## Build the browser version in a separate worktree

From the repository root, in a disposable checkout of the staging branch:
 
```sh
git apply --include='source files/public/realms/*'   'on-going work/006-living-shorelines/living-shorelines-source.patch'
NAN_BACKUP_PORTAL_URL='https://YOUR-WORKER'   node 'on-going work/008-private-github-backup/build-008.mjs'   'source files/public/realms' /tmp/new-age-backup-site
```

The patch changes that disposable checkout only. The build reuses the 007
touch controls and save namespace. Publish only generated site assets when
ready; don't commit the patched stable source or use the production preview
branch until a real authorization and round trip pass.

## Player flow

Open **Connect GitHub** on the title screen or under **Connections & saves**.
Install the app on **only one private repo** and authorize through GitHub.
Return to the backup window and choose **Continue**, select the private repo,
and choose **Back up current realm** or **Send backup back to game**. The
game asks before replacing its local save. Deleting, signing out of, or
clearing the portal does not delete the remote backup. To revoke access,
go to GitHub **Settings → Applications**.

This is a manual backup, not automatic syncing. It writes only
`new-age-nights/solo-realm.json` on the selected repo's default branch, up
to 4 MiB. Git preserves older versions in commit history. Keep that repo
private: the file is a normal save in the repo, visible to anyone you later
grant repo access. The portal sees the save only to transfer it. It rechecks
repo visibility on each operation. The short-lived OAuth session is
encrypted in a first-party HttpOnly cookie; no access or refresh token is
returned to the game. Offline play and Export/Import still work without it.

## Tests

`node test-worker.mjs` checks the OAuth state and PKCE exchange, session
storage, one-repo and private-only checks, conflict handling, backup and
restore, and sign-out using a mocked GitHub API.

For local Chromium integration, create disposable local TLS files
`key.pem` and `cert.pem`, generate the web fixture into
`test-fixture-docs` using `NAN_BACKUP_PORTAL_URL=https://127.0.0.1:19561`,
then start `node local-fixture.mjs` and an isolated Chromium with CDP on
port 19562. The fixture is test-only. Run `node local-check.mjs` to
verify two-origin popup messaging, backup and confirmation before restore.
