# Terrain and Water Voxels

The 3D Relief camera draws ground and water elevations at twice their simulated heights, with stronger slope lighting. Tiles still use exact saved heights for digging, foundations, and runoff. Heroes, buildings and stairs keep their original scale; Classic 2D and the distant atlas stay flat. Terrain picking intersects the visible triangle mesh.

Water moves in 0.1-unit layers, but its mesh now uses the same four sloped diamond facets as the land. Isolated water tapers into the banks, and adjoining wet tiles weld at their shared corners. No flat caps or vertical cube walls are needed. Water stays off dry banks and follows the lowest open path by comparing surface levels and shared ground sills. An inland pit does not fill from the ocean merely because it is below sea level; the coast still follows the tide. Water responds to walls and terrain, not claim lines. Finite springs and streams begin flowing near active heroes, and active runoff can continue behind fog. Water-only changes update a separate mesh.

Ordinary water flow no longer moves solid ground. Digging and filling still work, including cave-ins caused by digging. Earthquakes and tectonic shifts can raise or lower the ground and release unstable banks or fracture unsupported stone near the fault. The same host simulation drives co-op.

Close the game and local host, then extract this ZIP over Mouse Facing, Living Frontier or Material Worlds. Keep local-data, host.env, and runtime. Reopen with your usual launcher, or use offline/Ashen Realms.html for offline solo play. No new runtime, account, save conversion or installation is required.
