# Preview 022: Fractional object placement

Restart the existing auto-updating dedicated host and reload the hosted page on each device. No new download, save reset, or Windows installation is needed. The stable game and static itch.io/GitHub Pages builds are unchanged.

- Trees, shrubs (including wild rye), boulders, ore, crystal, gold and spring props use deterministic fractional world positions rather than tile centers. Seeded locations repeat after refresh and are shared between clients. Existing saved placements stay where they were. Unmodified natural resources in earlier worlds spread out within their original tiles.
- The pack lets you pick a nearby point for tree seeds, loose supplies and standard or modular mini-ballistae. Tree regrowth and felling preserve the exact root. Walking, gathering and visual effects use the actual resource position. Players and workers still have to be physically near what they touch.
- New wall runs can start at any angle and split into connectable sections without snapping to a grid. Setting an endpoint close to an existing section connects it. Market boundary flags keep each exact click or tap. New NPC building sites use fractional road frontage where terrain and access allow; existing buildings and roads keep their coordinates.
- Tile identities still track stocks, terrain height, digging, water and construction requirements. Only one harvest node occupies a tile, and placement still respects water, claims, clearances and materials. Dropping a stone or ore item makes a supply pile, not a renewable deposit.

## Test in game

Plant a tree seed near the edge of a clear tile. Drop a stack someplace else in your reach. Reload and check both stay where you left them. Switch between Classic 2D and Orthographic 3D and gather at the same visible trunk. On claimed land, stake a short diagonal wall and start a second run near its end.

The included source patch is relative to Preview 021. Run the included `test-float-objects.mjs` from the updated app root. The signed update feed contains the full server and browser app.
