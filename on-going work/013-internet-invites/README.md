# 013 · Internet invites (Windows host preview)

The Preview 012 launcher was private-network-only. A localhost or private IPv4
link cannot be used from cellular data. This preview adds a separate launcher
and a temporary HTTPS address through Cloudflare Quick Tunnel. It verifies the
address before the host can create a public link; friends need only a browser.
No router port forwarding, Node install, or Cloudflare login for this test.

Read [PLAYTEST.txt](PLAYTEST.txt) for Windows and phone test steps. Keep the host
console open. Restarting creates a different address, and guest seats are scoped
to that address. This is for playtesting, not a supported always-on setup.

## Implementation and limits

- Public requests hit a separate loopback listener: only game assets and
  room-scoped guest traffic are served. Realm creation, private resume codes,
  backup/setup and export stay off the guest listener.
- Existing single-use party invites, host moderation, and approved world
  annexes remain in place; internet guest cookies use a separate namespace.
- The public link isn't used for saves. Host simulation and SQLite saves stay
  under the extracted host folder. The stable and GitHub Pages builds did not
  change.
- HTTP/SQLite tests ran through a simulated HTTPS edge and tested guest join,
  movement, invalid/reused invites, host settings isolation, and moderation.
  The actual Cloudflare tunnel didn't connect from the restricted build network.
  Native Windows and a real cellular join still need a playtest.

## Source overlay

On a disposable extraction of Windows Host Preview 012, apply
`host-012-to-013.patch` from the root with `git apply`, and copy
`internet-host.mjs` to `worker/internet-host.mjs`. Run the fixture from the root
with `node /path/to/test-internet-host.mjs` (Linux, Node 24 with SQLite).
To rebuild the installer-free internet launcher, compile `launcher.go` for
`GOOS=windows GOARCH=amd64` with Go and place it at
`Host Tools/Start Internet Host.exe`. Include the official
[cloudflared 2026.12.0 Windows x64 binary](https://github.com/cloudflare/cloudflared/releases/tag/2026.12.0)
at `runtime/cloudflared.exe`, SHA-256
`d0e5ea55d46d0d28e5b55029f5a960b08751594634eb75e43652aeeb0082bcba`.
See [Quick Tunnel limitations](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/).
