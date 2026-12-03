# New Age Nights: Death of Retribution | HTML launch

Extract the Windows Portable ZIP and double-click **New Age Nights.html** for offline play. No installation, account or launch script is required. The HTML is the game, not a redirect.

For multiplayer or GitHub features, open **Host Tools → Start Multiplayer Host.exe**. It starts the bundled server and opens the game in your default browser. Leave its window open while playing. Invite over a trusted LAN or private VPN; there is no public matchmaking. An HTML file alone cannot start a native process or listen for other players.

In the host browser, open **Options → Connections & saves**. You can connect a private repository, run or disconnect backups, opt a realm into the public Ashen Hub, and prepare signed hero and world transfers. There are links in the panel for creating a private repository and a repository-scoped fine-grained token. Use **Back up now** after creating a hosted realm. Browser-only solo saves are separate; to play privately with backup, create a hosted realm and do not invite anyone.

Backups run every 10 minutes while the host is open, only to the configured private repository. Backups are one-way checkpoints, not automatic restore. Host settings and signed transfer preparation only work through localhost. Existing host.env settings are read for compatibility until replaced or disconnected in the UI. An existing host.env is never edited by the game; protect it, and remove or revoke an old token yourself if it is no longer needed.

## Updates and saves

Existing installations can keep using their old launchers and browser addresses. For an existing standalone save, reopen the exact same old HTML path in the same browser profile. Moving or renaming the HTML can give it a new browser save location. For hosted saves, keep local-data, host.env if present, and use the same host address and browser profile.
