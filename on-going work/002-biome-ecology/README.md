# 002 · Biome Ecology

A cumulative preview that includes **001 Spellbook**. Create a new test realm to see the biome layer. The stable build, old saves, and generated geography are untouched. An existing save keeps its original ecology; the new layer does not move land, roads, settlements or resource plots.

## Run the preview

- **Solo:** Download [002-biome-ecology-solo.zip](002-biome-ecology-solo.zip), extract to a separate folder, then open **New Age Nights - 002 Biome Ecology.html**. No account, install or network required.
- **Hosted co-op:** [002 host overlay](002-biome-ecology-host-overlay.zip) includes both previews' changes. Extract a fresh copy of the stable Road Bridges portable ZIP. Extract this overlay into that copy's **New Age Nights** folder, beside **Host Tools** and **runtime**, and replace matching files in the test copy. Use **Host Tools / Start Multiplayer Host.exe**, create a new local realm, then invite via trusted LAN or private VPN. This overlay expects the stable portable runtime, not a separately installed Node.js. Do not overlay a live copy or move over its `local-data`.
- **Source:** [biome-ecology-source.patch](biome-ecology-source.patch) applies at the repository root against the stable `source files/` from commit `e671947c642590cb37f4a5a5ebecffb13150054c`. Do not apply 001 first: this patch contains both milestones. Original solo source snapshot: `a15388096ced9753aa27657dfc89da9730ff44a6`.

## Hosted preview isolation

This replacement overlay keeps the browser seat and Continue selection separate per installation, even on the same localhost port as the stable game. Use a fresh test extraction and discard the older host overlay. The solo ZIP is unchanged. The new overlay prevents future overwrites; it does not restore a browser sign-in previously replaced by the older overlay. Corrected host and source snapshot: `618f13db115da7c48a531558fc65dc6412904677`.

## What to try

1. Start a fresh realm. The climate readout now also names the landscape. Compare an open meadow, mixed woodland, wet riverbank or cooler montane forest, in either Relief 3D or Classic.
2. Left-click a nearby bush. The first pick gives a regional fruit, such as serviceberry in meadows, blackberry in mixed woodland, salmonberry on wet riverbanks or huckleberry in montane woods. Once picked clean, the shrub shows no fruit and yields fiber as before. Alt-click and use the selection to inspect the plant and its region.
3. Open **Pack → Supplies**. Eat the fruit, sell it through an existing market, or choose **Pack as provisions** to convert one portion for cooking, trade, or your settlement pantry. Settlement workers still provision their regular food stock. Fell a tree and leave the stump to regrow: it keeps its species.
4. Open **C** to confirm the previous spellbook is still present; Shift+C remains Charge.

The habitat choices are game approximations of temperate vegetation, not a field guide. See the U.S. Forest Service references for [salmonberry stream habitats](https://research.fs.usda.gov/feis/species-reviews/rubspe), [serviceberry habitat](https://research.fs.usda.gov/feis/species-reviews/amealn) and [montane huckleberries](https://www.fs.usda.gov/pnw/pubs/pnw_gtr513.pdf#page=125).

## Verification

- Deterministic plant and fruit sampling across multiple regions; identical terrain heights and node locations before and after. Verified conservation through harvest, eating, pantry conversion and trade, and preserved stump species after reload.
- Full regression suite; local Linux HTTP/SQLite host checked new-realm ecology and guest pantry conversion. Native Windows launch and second-device latency were not checked.
- Headless Chromium ran the actual offline `file:` build: started a realm, displayed the region, harvested through a map click in a disposable test realm, converted fruit in the pack, checked the save, and reopened C spellbook. Automated mesh checks distinguish tree and shrub shapes and depleted fruit markers.

### SHA-256

- Solo: `c54d97d94b04edf29f68d154c750f464350ed61b65b4c52e8a8c6121c0a2dbf3`
- Host overlay: `8e580f2549e423c5516a40e4e53d2dd34ed57e85755f1950cd50fa915dfd8dcf`
