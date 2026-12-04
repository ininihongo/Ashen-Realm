# Preview 021: Wilderness regrowth

For the Windows auto-updating dedicated host (Preview 020 or newer). Close the host console and start the same executable again. Wait for “Starting verified Preview 021” and reload the hosted page in each browser. No new download is needed. Standalone itch.io and GitHub Pages are unchanged.

* Cut trees retain their stump and species. A new shoot grows up from it and reaches full size and stock after seven in-game days. Planted seeds take the same time. Uprooting permanently clears that tile.
* Bushes yield fruit first and then fiber. A depleted bush disappears, shoots emerge after about one in-game day, and the bush reaches full size and stock after four days. A bush cut for clearing does not come back. Bushes at full size are slightly larger.
* Meadows can yield wild rye; berries match their biomes. Standing trees offer seeds and suitable species supply tanning bark through inspection. Mine surface ore, crystals and alluvial gold; those and ordinary stone are finite. Dig coastal sand and riverbank clay, take dirt from soil, hunt for hides, and collect water from existing sources. Ash remains a wood-processing product.
* A cleared wild den can be recolonized after six in-game days if there is still suitable unclaimed habitat. This does not respawn defeated settlement forces.
* Existing realms adopt the cycles without resetting the map. Legacy stumps still marked for regrowth begin a new cycle; tiles already saved as permanently clear stay clear. Changing day length preserves progress. The default intervals are seven and four days; the Resource regrowth rate setting scales them for new cycles.

## Playtest

1. Reopen a saved hosted realm; check that the old world and inventory are still there. Fell a tree, keep its stump, and check the growing shoot on later game days. Uproot a different stump and verify it stays clear. Try both Classic 2D and Orthographic 3D.
2. Gather all fruit and fiber from a bush. It should disappear at depletion, then gradually return. Inspect a meadow patch for rye. Try inspecting an oak for seeds and bark.
3. Visit a rocky mountain or coastline and inspect an outcrop before collecting. Hitting the last unit removes the deposit; it does not grow back.

The signed host feed contains the full app. The source delta and focused regression test here are relative to Preview 020. Apply the patch from the 020 app root and place the test there to run `node test-wilderness-growth.mjs`.
