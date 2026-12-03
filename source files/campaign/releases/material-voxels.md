# Material-based terrain

The terrain is simulated as stacked 0.1-height layers. The orthographic 3D view still stitches the surface into a continuous mesh, so cuts and deposits join their neighboring tiles. The game stores the changed layers rather than copying the entire procedural world into each save.

- **Water** moves to lower neighboring water levels in the four cardinal directions. The active area can drain finite nearby freshwater into depressions. Poured water comes out of your inventory, and a pooled tile can be scooped back up.
- **Dirt** moves every other flow tick, on steeper banks only. It will rest at a slope rather than flattening all land. Digging below half the height of an eligible dirt bank still triggers the instant cave-in from the previous update.
- **Stone** stays rigid across small drops. A steep unsupported face with at least three contiguous rock layers can break into a slab. It lands as rubble rather than flowing one layer at a time. You can dig stone or rubble back into stone supplies.

Work wakes a bounded local area around the affected tiles; the whole continent is not simulated at once. Existing protected claims and construction restrict the spread. The layer and water changes are saved by the host and shared with co-op players. You can pause automatic changes in **Realm → Game options → Time and environment → Material flow**.

## Quick check

1. On neutral ground, Shift-click a tile and open **Terrain and water**. Dig a shallow basin. Select a neighboring uphill tile and click **Pour water**, then check the basin for pooled water. Use **Scoop water** to collect it.
2. Build a small dirt mound with **Add dirt**. A high bank will slump; a gentle slope will stay put. A low stone stack stays rigid.
3. Save or restart the host. The terrain materials and remaining water are still there.

Windows portable: extract and launch **Start Ashen Realms.cmd**; the runtime is included. No separate Node.js install is needed. The standalone **Ashen Realms.html** is offline single-player; it opens in a browser and stores that realm in the browser. Use the portable local host for multiplayer, the public Hub and optional private backups.
