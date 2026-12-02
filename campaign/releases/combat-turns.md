# Combat Turns and Runoff

- Combat runs in real time, with weapon-specific turns shared by heroes and NPCs. A swing visibly winds up, opens a short contact window and recovers. Each living target touched by a swing can be hit once, including allies. Moving during the telegraph can dodge it.
- Arrows and other missiles deal damage on contact rather than on launch; an off-target spell that expires does not explode. A fireball may splash after an actual impact. Raising an active forward guard spends stamina instead of health. An impact that empties stamina is still blocked, but the next one can damage health.
- WASD uses screen directions of the displayed view at every zoom, including holding a key while crossing from relief to the flat map. Mouse aim and panning also map to the same display coordinates.
- Real water levels can accumulate in hollows and travel down channels. A basin only spills once it has actual water above the outlet, not because a visual crest or leftover momentum pushed it uphill. The overflow can fill a downstream basin without making more water.
- Close the game and local host, extract over the current build, and keep `local-data`, `host.env`, and `runtime`. Offline HTML is included. No new installation.
