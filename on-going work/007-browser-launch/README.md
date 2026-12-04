# 007 · Browser Launch Preview

This branch is an opt-in delivery preview of New Age Nights: Death of
Retribution. It doesn't modify main, source files, campaign data, your
installed game, or existing saves. The source before this work is bookmarked
on `backup/pre-browser-preview` (commit `2bb1fae35193eecc5eaa9d359e05f0ca3a9f9922`).
The branch's /docs game layers the 006 Living Shorelines changes over Living Frontier.

## One-time setup

1. Open the repository’s **Settings → Pages**. Under **Source**, select
   **Deploy from a branch**, then pick **browser-preview** and **/docs** and save.
2. Wait for GitHub to display the published address. Confirm the game opens
   at https://ininihongo.github.io/New-Age-Nights--Death-of-Retribution/
3. On itch.io, open the project editor. For a private/draft test, set **Kind of
   project** to **HTML Game**, and upload `itch-launcher.html`. Mark it as the
   file played in the browser. Don't replace a public listing as part of testing.
4. On the project page, use **Run game → Open New Age Nights**. Bookmark the
   game tab. The itch upload contains no credentials, gameplay, or save storage.

## Quick acceptance test

- With the internet connected, start a disposable solo realm in the new game
  tab and move around. Wait for **Ready for offline play in this browser** at
  the bottom of the page. Reload and confirm **Continue a Previous Realm**.
- Close that tab. Disconnect from the internet. Open the bookmarked address
  again, click **Continue**, and confirm your world loads. Don't reopen the
  itch project page for this step.
- From the game lobby, export a save. To confirm restore, import it in another
  browser profile (after visiting the play URL once). Import will never
  overwrite an existing preview save without asking.
- If a new build is ready, close **all** tabs for the play address and reopen
  the bookmark. New files are verified and staged together. A running game
  keeps its previous build until its tabs are closed. Saves stay separate
  from the asset cache; clearing site data can still remove both.

The preview uses its own solo save namespace. It can import a supported raw
realm JSON file or an exported Browser Preview JSON backup. An existing
downloaded HTML game's browser storage is a separate origin; there is no
automatic migration from portable saves. Touchscreens have a drag joystick, tap-to-attack or gather, and a top-right
Interaction menu. Desktop mouse and keyboard remain available. Local QA
uses Chromium touch emulation, not physical iOS or Android devices. Public internet multiplayer, passwordless joining,
and standalone private GitHub backup sign-in are **not** included in this
preview. The existing portable host supports trusted LAN/private-VPN play
independently; do not expose that launcher to the public internet.

## Development

Generate the /docs output from the reviewed game modules:
```sh
node build.mjs "/path/to/public/realms" "/path/to/empty-output"
```
The manifest contains a SHA-256 hash of every cached file. The build stage
does not include multiplayer API endpoints, secrets or player files.
Run `node test-browser.mjs <CDP endpoint> <preview URL>` using a fresh
Chromium profile. The test creates/overwrites disposable browser-preview data.
