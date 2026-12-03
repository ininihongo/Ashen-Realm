# Orthographic 3D Relief

Ashen Realms now renders the same saved world as an orthographic 3D scene at normal play zoom. Far zoom still switches to the flat atlas, and **Display → World view → Classic 2D** lets you choose that view at any zoom. This is a visual upgrade; it does not convert saves or replace the simulation.

The terrain is made of diamond-shaped tiles from the viewing angle. Each tile has a center that uses its actual saved ground height and four corners that it shares with adjacent tiles. Joined corners form a continuous surface as individual tiles are dug, filled, or altered by cave-ins. The scene also draws water surfaces, paths, walls, and building stakes at terrain height.

A humanoid is one cube tall in the scene's scale. Heroes, townsfolk, guards, and hostile classes are articulated models, not cubes. Buildings use stacked blocks and two units per floor. Their roofs show at a distance; close up, the floor nearest the hero's elevation is exposed. Vegetation, rocks, carts, and props have volume and seasonal materials. Movement follows the original world directions, so the tilted camera shows cardinal steps diagonally.

The renderer uses WebGL when available and a software 3D renderer when unavailable. The software version draws the same geometry but can be slower, especially in large settlements; Classic 2D remains available. No drivers, downloads, sign-ins, or new dependencies are required by the patch.

## Quick check

1. Load an existing realm and zoom to travel view. Look for **3D Relief**, trees with visible sides, and the hero’s distinct model.
2. Shift-click a neutral tile in reach and dig. Reopen **Terrain and water** to confirm its height changes, or look for the cave-in result. Adjacent edges should stay connected.
3. Walk toward a house to reveal its interior, then climb a marked staircase. Toggle **Classic 2D** in Display without changing the save.
