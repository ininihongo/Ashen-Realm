# 014 · Unified Windows multiplayer host

This preview supersedes the two launchers in 013. One process runs the host
realm and handles both trusted LAN connections and guest-only HTTPS through
a temporary Cloudflare Quick Tunnel. It binds the tunnel entrance to loopback
and keeps host-only setup and backups out of public traffic.

- The party panel lets the host choose LAN or Internet and, for LAN, select a
  Wi-Fi or Ethernet adapter. Each guest needs a new invite token.
- A tunnel process failing at startup no longer takes LAN offline or says a
  verified link closed when it never came up. The helper's error and the HTTPS
  check result are shown in the console. The relay uses default protocol
  negotiation, retries once, and can be retried in the game.
- A transfer link still needs the staged code and host approval. The game uses
  the same default data folder and local browser identity as 013 when copied
  with its installation key. Nothing from the stable or standalone Pages
  version is changed.

See [PLAYTEST.txt](PLAYTEST.txt) for the Windows download test and save notes.

## Reproduce

From a disposable portable Preview 013 extraction, apply the patch with
git apply. Remove the two old files in Host Tools. Compile launcher.go for
Windows amd64 and place the result in Host Tools/Start Multiplayer Host.exe.
Keep the bundled portable Node, Cloudflare helper and licenses from 013.

From that folder, run test-dual-host.mjs with Node 24 on Linux. It uses test
fixtures for the LAN adapter and an HTTPS edge. It exercises LAN while the
tunnel exits, diagnoses that error, successfully retries without disconnecting
the LAN guest, and verifies the LAN and internet guests see each other in the
same world. Set BROWSER_CDP to a disposable Chromium CDP endpoint to run the
additional invite UI checks. Real Windows-to-cellular relay play still needs
a device test. For details on relay network requirements, see
[Cloudflare connectivity pre-checks](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/troubleshoot-tunnels/connectivity-prechecks/).
