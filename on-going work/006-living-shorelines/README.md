# 006 · Living Shorelines

The physical wave solver now lets wind move the surface of surveyed water
away from the player too. The old solver started wind waves only near a
player, and only on seawater. The preview starts bounded wind bands across
charted water and lets wind move connected inland water. Terrain and walls
still control which wet cells connect. Crests and troughs come from water
moving between cells, not an animated shader or freshly spawned water.
An unforced pond can still be calm. Downhill flow, dam and water accounting
rules remain intact. Includes 005 Smooth Multiplayer.

## Run it

- **Solo:** Extract [006 standalone solo](006-living-shorelines-solo.zip).
  Open **New Age Nights - 006 Living Shorelines.html**. The preview's browser
  save is separate from Living Frontier's. No network, account or install needed.
- **Co-op:** Close your current host. Extract [006 host overlay](006-living-shorelines-host-overlay.zip)
  into a fresh **Living Frontier** portable copy, beside **Host Tools** and **runtime**.
  Replace matching test files and start **Host Tools / Start Multiplayer Host.exe**.
  You do not need to apply 005 first. Do not overlay your current installation or
  copy over its local-data. No separate Node.js installation is needed.
- **Source:** [living-shorelines-source.patch](living-shorelines-source.patch)
  applies from the repository root against stable commit
  `e1b396aea8b10250e8ed63f0b9d6ae9473ec25f4`. Development snapshot
  `e7d5631e4aaeed0fe1f7cbd3fbec665e79b0017e`.

## Check it in play

Survey a coast, step back inland, then middle-drag the camera toward the
charted ocean. Leave the character still and watch the coast for 15 seconds.
In multiplayer, try this on both seats after each has charted the coast.
Try it on a windy stretch of inland water too. In Realm options,
**Material flow** must be on; setting weather intensity to zero suppresses wind.

## Verification

- Stable and 005 both reproduced a stationary surveyed coast on the actual
  localhost server. In the same two-seat test, 006 sent changing crest
  heights and foam on the host and guest, without player movement.
- Physical tests cover distant ocean, wind on inland water, calm water,
  volume conservation, downhill flow and scenery obstruction.
- Actual Chromium opened the standalone HTML, ran a disposable realm,
  and saved moving water around a distant shore without writing stable storage.
  Windows native launcher and second-device latency were not measured.
- Solo SHA-256: `70afae47f96d4d1116e4f4f5c8d5cbe02d5f02cc2a2867b4b5e5ebe40da0f4de`
- Host overlay SHA-256: `a13ab7a45c6761a0869d9f4b473f761841d4ac8b058c8733caa14481fc1e14ad`
