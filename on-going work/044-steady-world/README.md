# Preview 044: Steady World

Rain, snow, hail and wind-blown particles now move through world coordinates
instead of following the player. Classic, relief and first-person views share
the same world-anchored weather.

Orcs now take continuous steps between camp planning updates. Fighting and
survival movement override competing travel orders. Their client display no
longer snaps ahead to a newly visible unit's latest position and then shows
an older position. Distant drawing meshes and motion history unload without
stopping simulation or deleting saved terrain and exploration.

Multiplayer state delivery avoids redundant large snapshots. The Performance
readout separates game reply, browser body/parse time, and host work when that
information is available. The game-reply number is not a network ping.

To test, walk across terrain in rain or snow and follow a marching Orc band.
For multiplayer, restart the existing host and check Controls → Performance.
