# Ashen Realms: Local Host
Run the game and save it on your PC. Friends’ browsers connect to your host, not to OpenAI. Conversations and developer events use preset options.

## Start on Windows
1. Extract **Ashen Realms - Windows Portable.zip** completely. No Node.js or npm installation is required.
2. Double-click **Start Ashen Realms.cmd** for this PC only, or **Host Ashen Realms Multiplayer.cmd** for a trusted LAN/private VPN. Leave its window open. The bundled runtime stays inside the game folder.
3. In the browser, choose **Host a local realm**. Saves are under `local-data`. Keep this folder and use the same browser profile and address to resume. If you’re upgrading, close the old host first, then extract into the old game folder without deleting `local-data` or `host.env`.
4. To host for friends, use the reachable private-network address printed by the launcher. Use it yourself before creating a new multiplayer realm so invite links point to that address. Friends use the same address with their own browsers. If Windows Firewall asks, allow access on Private networks only. Don’t expose this app directly to the public internet or port-forward it. Remote friends need a trusted private VPN that can reach the host.
5. **Realm → Players, invites and developer options** offers both invite types. Only share a link with its intended recipient.

## Two invite types
- **Player:** Bring a hero’s gear, inventory, experience and stats, or join with a fresh hero. Progress in the host’s world is separate from the source hero.
- **Player + world:** Also propose adding the source’s charted region. The host must choose **Approve atlas annex**. The source stays unchanged. Existing bounds apply: 3,072 tiles per side per chart and up to eight annexes. Maps meet along ocean seams. This is not an infinite-world merge or full continent translation.
- **Same server:** Copy the source’s private resume code in the original browser and enter it when accepting the invite. Don’t send the resume code to anyone else.
- **Another installation:** Open the source realm and choose **Realm → Export hero transfer** or **Export charted world transfer**. Send the signed .json to the receiving host; verify the displayed fingerprint with them separately. The receiving host runs **Stage Ashen Transfer.cmd**, then gives you the resulting private transfer code. Paste the code into the matching invite. Only share a transfer with a trusted host: it contains your hero and, for world transfers, the charted world. The earlier standalone HTML edition’s browser-only saves aren’t automatically imported.

## Connect GitHub
Two independent paths: public campaign content is read as data; save checkpoints are written to a separate **private** repository.

1. Open [Create a GitHub repository](https://github.com/new). Name it `ashen-realms-saves`, select **Private**, turn on **Add README**, then create it. Copy the owner and repository name from its address, for example `riverfox/ashen-realms-saves`.
2. Open [Create a fine-grained token](https://github.com/settings/personal-access-tokens/new). Select your account as resource owner, choose **Only select repositories**, select your save repository, and set **Contents** to **Read and write**. Generate the token and copy it. Never share it or paste it into the public Hub.
3. Double-click **Set Up Ashen GitHub Saves.cmd** in the game folder. Notepad opens `host.env` without replacing existing settings. Fill in the two values and save:

   ```text
   ASHEN_SAVE_REPOSITORY=riverfox/ashen-realms-saves
   ASHEN_GITHUB_TOKEN=PASTE_YOUR_TOKEN_HERE
   ```

4. Restart the host. Once you have a local realm, double-click **Sync Ashen GitHub Saves.cmd** to test immediately. Look for a written or unchanged checkpoint, then verify the `campaign-saves/` folder in your private repo. If it fails, check that the repo is private, the token is not expired, and the token has Contents write access to that exact repo. The host also checks about every 10 minutes.

For a printable checklist with copyable links, see [GitHub Backup - Start Here.txt](../../GitHub%20Backup%20-%20Start%20Here.txt).

Checkpoints include player stats, world state, campaign events, and recorded preset choices. They omit resume codes, browser identities, invites, and free-text radio logs. They are one-way archives, not active multiplayer storage or automatic cloud restore. Copy the full `local-data` folder when the game is closed to back up a working installation, including existing seats. GitHub failures don’t stop play. A realm that exceeds the 8 MB checkpoint limit is skipped without replacing its previous archive. Other realms still back up, and the sync summary shows how many were uploaded, unchanged, or skipped.

## Playtest
- Open **Quests → Travellers’ leads** and walk to a nearby starter community. Follow the roads, then check **Town ledger → World chronicle** as towns build, send scouts and envoys, or go to war.
- Shift-click one tile, press **E** and choose **Dig**. That tile should lower by 0.1 and its neighbor should not change. Fill it back with the dirt. In **Build**, check the whole highlighted footprint; red indicates it needs leveling.
- Create a realm, close and relaunch the host, and check that stats and inventory survive.
- Invite a friend using **Player**, then test **Player + world** with a different guest. Approve the annex and check the ledger.
- As guest, try a developer action before and after the host grants that power. Test ghost mode and confirm the host can still see you. A developer cannot kick the host or another developer.
- Click a preset NPC option, then check the private GitHub checkpoint after sync. Live GitHub and your network must be verified on your installation.

For patch details and save compatibility, see [Living Frontier and Tile Foundations](living-frontier-tiles.md).

See [Slow Time and Public Ashen Hub](slow-time-and-ashen-hub.md) for opt-in quest updates and the slower local day.

See [Game options](game-options.md) to customize the rules before starting a new realm or while you play.

## Source builds
The download includes the official standalone Windows x64 binary. Contributors can reproduce the download with `python scripts/package-windows.py`. For development from source, `npm run start:local` remains available.
