# Living Frontier and 3D Controls

## Settlement work behind the fog

The local simulation now starts regional settlements before you discover them. Local players moving into a new district bring nearby undiscovered settlements into the background simulation, without lifting fog or drawing their buildings early. Residents use the same jobs, trips, stockpiles, and daily routines as discovered residents. You can arrive to find a town already working.

The host stages these settlements in small batches to keep the world responsive. Previously started settlements keep running after a player leaves. The region around active players is prepared, not the entire procedural map; closing the host or browser still pauses offline progress.

## 3D controls

In **3D Relief**, W moves up the screen, A left, S down, and D right. You can still press two directions together. The flat map keeps its original controls. The isometric camera, movement speed, collision, stair transitions, and save format are unchanged. NPCs turn in the direction they actually walk, including doorways and turns around obstacles; an attack can still aim at its target.

## Quick check

1. Load a realm and zoom to **3D Relief**. Walk a few steps using each WASD key on open ground. Verify the movement follows the edges of the screen.
2. Follow a walking resident around a turn. Verify the model turns with them and keeps its last heading when it stops.
3. Spend some time in the starting area, then approach a still-unexplored settlement. Its residents should have started their routines before you cleared the fog.
