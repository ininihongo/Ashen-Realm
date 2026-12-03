# Smooth Shores and Sediment

- Natural shore profiles flatten through the tidal zone; dry river channels blend into their banks instead of acquiring a step at the river tile boundary. The shore profile uses real terrain heights shared by the mesh and the water simulation. Player-placed earthworks, stone and existing terrain edits are not erased.
- Sediment comes from sustained real water transfers. Flow has to build up enough shear over several in-game days to move even 0.01 height of soft ground. Sediment rides downstream and settles when the water slows or recedes. Still water and a single wave do not change the bed. Roads, structural foundations, masonry, stone and protected town ground are not worn away by this local model.
- A coastal crest can add a new layer to already-wet shallows, paid from the same finite ocean reserve. Runoff can flow over existing water as the hydraulic head allows. One shallow layer looks lighter; deeper stacks are darker. Foam, reflected waves, and the clipped diamond surface remain.
- Local erosion and sediment are saved with the realm; this is a bounded simulation, not erosion of the whole map while the game is closed. The Material flow setting can pause it.
- Close the game and local host. Extract over Waves and Foam, keeping `local-data`, `host.env` and `runtime`. The replacement offline file is also bundled. No new installation.
