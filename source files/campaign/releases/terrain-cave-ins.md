# Terrain cave-ins

Use **Shift-click** to select a terrain tile. **Dig** removes 0.1 height and adds one dirt to your pack. If the freshly dug tile is at or below half the height of a higher neighbor, the highest eligible neighbor loses 0.1 height and that dirt fills the hole back in by 0.1. Against ground that starts at 1.0 on every side, the fifth dig in the middle starts widening the hole rather than deepening it.

The game checks all eight neighbors, including diagonals. The cut uses each tile’s actual surface height. A cave-in never takes dirt from another claim, a protected town, another stitched landmass, or a tile at its hand-digging limit. It clears worn footpaths only on tiles being reshaped. **Add dirt** still uses one dirt and raises only the selected tile.

Try it by digging the same tile several times on a relatively level patch. A notice appears when the nearby bank gives way. Check the tiles around the hole to see the lowered edges.
