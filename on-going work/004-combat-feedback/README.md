# 004 · Combat Feedback

Includes **001 Spellbook**, **002 Biome Ecology**, and **003 Frontier Taverns**. This preview changes presentation on top of the existing attack timings, hit rules and resource yield. Use a disposable realm in a separate folder/profile.

## Run the preview

- **Solo:** Extract [004-combat-feedback-solo.zip](004-combat-feedback-solo.zip) and open **New Age Nights - 004 Combat Feedback.html**. No install, account, or network needed.
- **Co-op:** Extract a fresh copy of the stable Road Bridges portable ZIP. Apply [004 host overlay](004-combat-feedback-host-overlay.zip) in that test copy's game folder, next to **Host Tools** and **runtime**, replacing matching files. Start **Host Tools / Start Multiplayer Host.exe**. This overlay requires the base bundle's included runtime. Do not overlay a live install or its `local-data`.
- **Source:** [combat-feedback-source.patch](combat-feedback-source.patch) applies by itself against the stable `source files/` from commit `e671947c642590cb37f4a5a5ebecffb13150054c`. Source snapshot: `e22f5781447290d5366356415e27d117219b34c1`.
- The solo ZIP is unchanged from tested snapshot `5f4bae923c506fef57a7184faad6424a6539ff4a`; browser identity and Continue isolation apply only to the hosted overlay.

Verified stable and both previews each kept their own **Continue** selection when launched one at a time on the default localhost address, in one Chromium profile.

## What to try

1. Gather from a tree, bush, stone or water. Then fight a foe with a melee weapon. Listen for distinct successful hit, guard and door contact sounds. An empty swing does not play a hit. Try a spell to hear its separate impact cue.
2. Compare Classic and Relief. Relief uses more visible contact particles, revised combat poses and more detailed gear. Strike downstairs, then upstairs; effects should stay on the appropriate floor. If you have the first-person view unlocked, nearby contacts ahead of the crosshair give brief feedback without showing the hero model.
3. Open **Options → Sound**. Change volume or mute effects; settings belong to the current browser and have no effect on the other player. The browser permits playback after a control gesture.
4. In co-op, stand outside a tavern while a partner attacks inside. The host and guest share the same authoritative contact but should not hear contacts in a different room. Then stand in the same room.

## Verification
- Verified one Chromium profile could reopen owner-bound realms after alternating between stable and both updated previews on different localhost ports. Each preview installation uses its own browser seat; use a fresh test copy and realm rather than an older 001/002 preview save.

- Full regression suite, including the authoritative upstairs/door fixture, deduplication and room isolation, and the existing first-person pointer and control tests.
- Actual Chromium `file:` build verified no audio voice on a miss, one native Web Audio voice on contact and persisted mute. Two local HTTP/SQLite seats observed the same confirmed impact ID; the effect reader played it once for the player in the room and rejected it for the player outside. Native Windows launch, two-device latency, and subjective speaker loudness were not retested.
- Solo SHA-256: `4645bd7cc0f1ae5121195cf6e5ae3354ce95f322777f97c2ffea4bece6ccc1ec`
- Host overlay SHA-256: `3e528989d33d13458004caea45970fc44f1f8737a6db78b9a47ee7233824be87`
