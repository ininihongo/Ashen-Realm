# 003 · Frontier Taverns

A cumulative preview with **001 Spellbook** and **002 Biome Ecology**. The stable game and existing saves are not replaced. Test in a separate folder/profile and start a disposable realm. You can build a tavern in a copied existing realm; the preview does not add one retroactively to established towns.

## Run the preview

- **Solo:** Download [003-frontier-taverns-solo.zip](003-frontier-taverns-solo.zip), extract, then double-click **New Age Nights - 003 Frontier Taverns.html**. No account, download at launch, or prerequisite install.
- **Hosted co-op:** Download the [003 host overlay](003-frontier-taverns-host-overlay.zip). Extract a fresh copy of the stable Road Bridges portable ZIP first. Extract this overlay into that test copy’s **New Age Nights** folder, beside **Host Tools** and **runtime**, replacing matching files. Run **Host Tools / Start Multiplayer Host.exe** as usual. This is not a standalone host download; it uses the base bundle’s included runtime. Do not copy a live save or overlay an existing installation.
- **Source:** [frontier-taverns-source.patch](frontier-taverns-source.patch) applies at the repo root against the stable `source files/` from `e671947c642590cb37f4a5a5ebecffb13150054c`. Apply this patch alone: it includes 001 and 002. Development source snapshot: `8e57ae948c3d06a179af02ae4998f3c1de6f359f`.
- The solo ZIP is unchanged from tested snapshot `dfb76a2f075acd70b6db137724f0308ade8a5153`; browser identity and Continue isolation apply only to the hosted overlay.

Verified stable and both previews each kept their own **Continue** selection when launched one at a time on the default localhost address, in one Chromium profile.

## Playtest

1. Raise a claim flag; construct a **Tavern**, **Storehouse**, and **Bank**. The tavern requires 14 wood, 8 stone, 4 fiber and 26 units of work at the default settings. Use a dry, flat, clear lot. Assign an **Innkeeper** and a **Banker** through a resident’s dialogue.
2. Stock the storehouse with food or water. Bread and pottage made using the existing bakehouse recipes can also be delivered. Watch the innkeeper collect actual stock and carry it through the door. Enter and press **Use room** or ask the innkeeper for the menu. Buy a serving and check the pack. If out of stock or the innkeeper is away, you won’t be charged.
3. At dusk, follow the banker from the tavern to the bank. The banker physically carries 25% of gross sales, with fractional gold carried forward, not paid twice. The tavern retains the rest.
4. Eligible workers can visit the inn to join a company without losing their day jobs. Once at least two have enlisted, a stocked settlement with expeditions enabled can send them to a nearby wild threat or hostile camp. Travelling adventurers can detour to a stocked foreign inn near their route at dusk, buy a meal and water from their own gold, sleep in separate cots, and resume their route at dawn. The tavern does not spawn visitors on demand or charge separately for beds.

## Checks
- Verified one Chromium profile could reopen owner-bound realms after alternating between stable and both updated previews on different localhost ports. Each preview installation uses its own browser seat; use a fresh test copy and realm rather than an older 001/002 preview save.

- Field simulation verified normal construction, real deliveries, no remote or sold-out purchase, four sales totalling 24 gold, six gold physically collected, conserved funds through reload, separate guest cots, paid meals, dawn departure, and a real expedition with workers recruited from a player settlement.
- Full regression suite: 114 PASS lines. Real Chromium `file:` preview: start a realm, load a disposable tavern fixture, open **Use room**, buy pottage, check pack and autosave. Real two-seat local HTTP/SQLite host: signed-in local guest buys, host sees the shared till, and remote/sold-out purchases do not go through. Native Windows launch and second-device latency were not retested.
- SHA-256 solo: `f2aab35f5200f3b60fc9eee844f884d376469f06de8a6b448091e30e71576843`
- SHA-256 host overlay: `05b3b5276d5656ffffb4d31c313146a6ad24e0741db38d2037b5606fdf8c2220`
