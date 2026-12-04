# Preview 020: Auto-Updating Host

This is the dedicated Windows host preview channel, not the public browser
solo release. Existing Preview 016–019 hosts can apply the one-time automatic
update setup. New hosts can start with the complete Windows portable package.
Keep the host's existing installation folder to retain worlds and invites.

After that setup, launch the same **Host Tools → Start Multiplayer Host.exe**
as usual. The launcher checks the manifest, verifies any new release, and
switches the server and its browser files together. Friends reload the host's
page after the server restarts; they do not download a host package.

The checked-in release payload contains only game/host program files. It
contains no save database, installation keys, invite settings, HTTPS material,
private repository credentials, or code-signing private key.

## Publishing another verified host preview

1. Build the full host app including the current browser client and run the
   local game, save compatibility, and direct-host smoke tests. Keep the
   startup readiness handshake, original host-data environment, and serve
   HTML/assets without forcing guests to reuse a stale cached build.
2. Increment the numeric release sequence. Run
   `node pack-release.mjs <app directory> <feed directory> <sequence> <authorized private signing key file>`
   from this source directory. The pinned Ed25519 public key verifies the
   output, and the packer rejects unexpected files. Do not commit or ship a
   signing key. Do not overwrite previous numbered release payloads.
3. In a single commit update `feed/latest.json` and add
   `feed/releases/<sequence>.json.gz`. Verify the two real GitHub raw URLs.
   Only signed releases on this feed are fetched by the host. Never set
   `latest.json` to raw source or a dev workspace. Feed format 1 is for
   backwards-compatible save storage; incompatible storage or a new host
   runtime require a separately announced installer upgrade.
4. Run the signed update and fallback fixtures. For rollback, publish a
   newer signed sequence containing the last working app, never a smaller
   sequence number.

`source/` contains the installed bootstrap and release packer.
`tests/test-updater.mjs` exercises the real loader with a fixture feed.
The existing Start Multiplayer Host.exe starts portable Node and runs the
installed bootstrap at worker/local-host.mjs. runtime and the bootstrap
are not replaced by the release feed.
