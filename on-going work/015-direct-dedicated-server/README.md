# Preview 015: Direct-connect Dedicated Server (Windows x64)

Starts the authoritative game server with one EXE and creates host-data beside
it. The console shows guest joins, save activity, and HTTPS status. The Windows
package includes portable Node and a Caddy HTTPS helper, not the temporary
Cloudflare relay. The host and LAN work even without internet or port forwarding.

Internet is opt-in in the host's local invite panel. It needs a publicly
reachable IPv4. Forward external TCP 443 to TCP 8443 on the host PC; TCP 4182
stays private. Caddy gets a trusted short-lived IPv4 certificate using Let's
Encrypt TLS-ALPN-01, and renews it. Guests connect directly using the resulting
HTTPS invite in their browser. Only the guest game entrance is reachable
through HTTPS. Host controls and private backups remain on loopback. LAN and
internet guests share the same realm and database.

[PLAYTEST.txt](PLAYTEST.txt) has setup, mobile test, and save migration steps.

## Source overlay and QA

From a disposable extraction of Windows host preview 014, apply
host-014-to-015.patch; add direct-host.mjs under worker, remove the old
internet-host.mjs and cloudflared binaries, and add the v2.11.9 Caddy Windows
x64 executable and license under runtime. Build launcher.go for Windows amd64
and place the result in Host Tools as Start Multiplayer Host.exe.

From the root of the extracted game on Linux, run test-direct-host.mjs with
Node 24 and OpenSSL, setting TEST_CADDY to the absolute Caddy Linux executable
path. It generates a temporary certificate for a loopback-only fixture and
does not request a certificate for a third-party IP. The production Caddy
configuration was separately checked to use the ACME shortlived profile and
no public admin listener. Live Windows launch, router configuration, and
public certificate issuance are still to be tested at the host.
