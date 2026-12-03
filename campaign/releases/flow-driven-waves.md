# Flow-driven waves

The 3D, Canvas fallback, and Classic renderers no longer paint a time-based ocean swell. Visible crests and troughs now come from a signed water-volume transfer on the faces of connected wet tiles. Wind, a splash, and moving runoff can impart momentum to those faces. Open wet paths carry the wave, walls stop it, and calm water with no forcing stays calm. The diamond mesh and fade between real simulation updates are retained. Foam follows the flow without adding water.

Ordinary block sharing, overflow, and coastal deposits cannot put water on higher terrain, even when the donor is stacked high. A descending channel can still fill; a low or level route over a shared sill can still carry overflow. A wave can travel across the free surface of connected water without depositing a block on higher dry ground.

Old saves keep stored water and lose only their old cosmetic wave offsets. The solver is bounded: wind introduces physical waves near active players and existing disturbances can travel offscreen. Unsimulated ocean no longer displays waves from a shader.

After saving, restart the host and refresh, or reopen the offline HTML. Compare a calm sheltered pool with exposed water in windy weather. Try adding water next to a raised bank and a lower cut: the cut should fill and the high bank should stay dry.
