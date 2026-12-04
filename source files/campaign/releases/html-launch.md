# New Age Nights: Death of Retribution | HTML launch

Extract the Windows Portable ZIP and double-click **New Age Nights.html** for offline play. No installation, account or launch script is required. The HTML is the game, not a redirect.

For multiplayer or GitHub features, open **Host Tools → Start Multiplayer Host.exe**. It starts the bundled server and opens the game in your default browser. Leave its window open while playing. Invite over a trusted LAN or private VPN; there is no public matchmaking. An HTML file alone cannot start a native process or listen for other players.

In the host browser, open **Options → Connections & saves**. You can connect a private repository, run or disconnect backups, opt a realm into the public Ashen Hub, and prepare signed hero and world transfers. There are links in the panel for creating a private repository and a repository-scoped fine-grained token. Use **Back up now** after creating a hosted realm. Browser-only solo saves are separate; to play privately with backup, create a hosted realm and do not invite anyone.

Backups run every 10 minutes while the host is open, only to the configured private repository. Backups are one-way checkpoints, not automatic restore. Host settings and signed transfer preparation only work through localhost. Existing host.env settings are read for compatibility until replaced or disconnected in the UI. An existing host.env is never edited by the game; protect it, and remove or revoke an old token yourself if it is no longer needed.

## Updates and saves

Existing installations can keep using their old launchers and browser addresses. For an existing standalone save, reopen the exact same old HTML path in the same browser profile. Moving or renaming the HTML can give it a new browser save location. For hosted saves, keep local-data, host.env if present, and use the same host address and browser profile.

## Living Frontier stable update

Extract this release to a new folder. Do not overwrite an existing game or copy
its local-data into this package. Solo and hosted play are still install-free;
nothing has to be downloaded once the archive is extracted.

- **Spellbook:** Buy Ember Orb and Aether Lance scrolls at markets, learn them
  from Pack, and press C to ready a spell for left-click. Mage allies and enemies
  use mana, wind-ups, projectiles and cooldowns. Space still attacks with your
  weapon; Shift+C is Charge for selected formations.
- **Regional ecology:** New worlds have distinct forest, meadow, riverbank,
  shore and upland vegetation, with regional berries. Eat, trade or pack fruit
  as provisions; tree regrowth retains species. Existing world geography is not
  regenerated.
- **Taverns:** Build and furnish an inn, supply it from the storehouse, serve
  meals and drink to travellers, and lodge them in one of four beds. Workers can
  enlist as adventurers without losing their day jobs. The banker walks to
  collect 25% of takings and deposits it at the bank.
- **Combat presentation and sound:** Distinct swing and guard poses, gear
  details, and impact feedback for fighting, shields, cover, doors and
  resources. Options > Sound has persistent mute and volume controls. This
  update does not change hit rules or attack timing.
- **Hosted save isolation:** This install uses a separate browser seat and
  Continue selection even at the original localhost address. To play your old
  world, keep using its original game and browser address/profile. This release
  does not import old browser sessions automatically.
