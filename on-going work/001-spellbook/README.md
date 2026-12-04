# 001 · Spellbook

A cumulative preview based on stable source commit `e671947c642590cb37f4a5a5ebecffb13150054c`. The stable game and saves are not changed.

## Run the preview

- **Solo:** Download [001-spellbook-solo.zip](001-spellbook-solo.zip), extract it into a new folder and open **New Age Nights - 001 Spellbook.html**. No account, install or network required. Use a fresh test realm.
- **Hosted co-op:** The [host overlay](001-spellbook-host-overlay.zip) reuses the runtime and host launcher from the Windows Portable build. Extract a fresh copy of the stable **Road Bridges** portable ZIP into a separate test folder. Extract the overlay into the top-level **New Age Nights** folder inside that copy (next to **Host Tools** and **runtime**) and allow it to replace the matching test files. Start **Host Tools / Start Multiplayer Host.exe** in that test copy and use normal trusted LAN or private VPN invites. Do not apply the overlay to a live install or copy over your old `local-data`. The overlay is not a standalone download; no separate Node.js installation is needed with the base package.
- **Source:** [spellbook-source.patch](spellbook-source.patch) applies at the repository root from the baseline above. The source patch includes the tests.

## Hosted preview isolation

This replacement overlay keeps the browser seat and Continue selection separate per installation, even on the same localhost port as the stable game. Use a fresh test extraction and discard the older host overlay. The solo ZIP is unchanged. The new overlay prevents future overwrites; it does not restore a browser sign-in previously replaced by the older overlay. Corrected host and source snapshot: `93f77541aabc611c9b6d281f89da3a8e2ddc5f79`.

## What to try

1. Enter a generated village, town or city market. Stage and purchase an **Ember Orb** or **Aether Lance** scroll from the existing counter. These cost 9 and 16 gold with default settings; earn gold from loot or trade if needed.
2. Open **Pack → Supplies** and choose **Learn spell**. One scroll is consumed. You can sell or drop duplicates rather than losing them to a second learn attempt.
3. Equip a wand, runed staff or grimoire. Press **C**, ready the learned spell, then left-click in the direction of a foe. Ember Orb splashes on impact; Aether Lance is longer-range and has no splash. Mana is spent only on an accepted cast. Spellbook readies the left-click fallback; direct resource gathering still works, and **Space** uses your normal weapon.
4. Select a company with **1**, **2**, or **3**. **Shift+C** still orders Charge; plain **C** opens the spellbook. Try **Restore normal left-click attack** in the spellbook.
5. Reopen the same preview to check the learned spell and readied slot survive. On a hosted test, a second client should see an actual spell wind-up and projectile. Local mage allies and hostile casters use the same mana/projectile rules.

## Verification

- Automated gameplay and regression suites, including purchases, duplicate scroll use, insufficient mana, cooldowns, collision/splash, allied and enemy casters, retained gathering and company commands.
- Chromium smoke test of the actual offline HTML from a `file:` URL, including starting, learning from the pack, C, readying, left-click casting, and autosave.
- Local Linux HTTP/SQLite host regression with two authenticated game seats: guest transfers their learned spell, casts, and the host sees that cast. Native Windows launch and second-device latency were not checked for this milestone.

### Archive SHA-256

- Solo: `e6d643b8dd43f503990f59748ca01047883ff06dde982ccfceb3ff7def8859f0`
- Host overlay: `186113bbdb4d335ac2f1c2cd38ee65f1148a41a8fe6b35f9ab1bfaf65ceed9ea`
