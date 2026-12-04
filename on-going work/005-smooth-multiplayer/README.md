# 005 · Smooth Multiplayer

This playtest targets the multiplayer pause-and-catch-up effect when the local
player stands still. Solo HTML, save format, gameplay rules and stable files are unchanged.

The client had been polling a quiet local host every 280 ms, just before the
host’s 300 ms window for reusing an unchanged world state. With no movement
to request fresher state, usable world updates could arrive around 560 ms
apart; the animation buffer was capped at 190 ms. The client now polls
quiet local hosts just outside that window. Animation playback buffers the
interval between actual world updates, ignores repeat timestamps, and
gradually adjusts playback rather than jumping to the next update.
Movement and combat still send input on the existing faster path.

## Try it

1. Use a fresh extraction of the **Living Frontier** stable Windows Portable
   ZIP. Do not overwrite your existing install or copy over its local-data.
2. Extract [005 host overlay](005-smooth-multiplayer-host-overlay.zip) into the
   test copy’s **New Age Nights** folder, next to **Host Tools** and **runtime**.
   Replace the two matching preview files, then run **Host Tools / Start Multiplayer Host.exe**.
   No separate Node.js installation is needed. This update does not change solo HTML.
3. Near moving residents, release all movement keys for 15 seconds. Move for a
   moment and stop again. Test alone in a hosted realm, then with another
   player on trusted LAN or private VPN. Look for NPCs and active animations
   to keep moving rather than freeze and speed up. If there is still a
   pause, note whether you were host or guest, and the scene where it happened.

[Source patch](smooth-multiplayer-source.patch) applies at the repository root
on stable commit `e1b396aea8b10250e8ed63f0b9d6ae9473ec25f4`. Development
snapshot: `6b1f57b7167e01685e5521df62872f63154bd0b7`. This preview builds on
Living Frontier, which already includes 001 through 004.

## Checks

- Real Chromium on the local HTTP/SQLite host: longest render-clock pause
  at rest was 717 ms before and 117 ms after, in the measured runs.
  After moving and stopping, the longest pause was 433 ms before;
  the patched sample showed no stopped render-clock frames.
- Full regression suite: 118 PASS lines.
- Added a regression for quiet and fast polls, repeated timestamps,
  variable co-op update intervals and reconnect/rewind. The game's own
  local co-op checks cover both seats. Actual second-device latency and
  native Windows launcher were not measured for this preview.
- Host overlay SHA-256: `79cfdd64e1c7a902df459f972ed10162306da1035cf5f9bb5c6c2a6c17e0e46e`
