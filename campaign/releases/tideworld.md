# Tideworld

## Water
- Visible ocean shares a world-coordinate wave field driven by realm time and weather. Fronts continue when a camera pans away; approaching water does not start its motion. WebGL animates the surface with one clock and no new sea mesh upload each frame. Classic and software 3D draw the same phase in moving bands clipped to charted ocean.
- Terrains and physical water voxels keep their own boundaries. Connected current can move and propagate across chunks, while a dry sill separates bodies. Ordinary waves no longer deposit collectible water across a beach. A physical runoff transfer requires descending (or nearly level) ground, sufficient downhill hydraulic head and an open edge. Existing rain-fed pools and saved water are not deleted.
- Water blends between updates and the software renderer caches settled terrain. The simulation runs bounded active detailed fronts, not a full-resolution fluid solve for every undiscovered tile.

## Camera and hands
- Middle-drag freely pans. Actual WASD movement snaps the camera back to follow the hero without changing independent mouse aim.
- Left-click gathers or attacks the nearest eligible target in front; right-click still blocks. E interacts with a valid target ahead without requiring a selection click. Shift-click remains available for precise land editing.

## Ground
- Modern local realms have 3.55× relief. Procedural plates generate steep, jagged ranges at convergent seams outside the starter region. Plate features drift slowly. A quake speeds up the local displacement and can raise a ridge or open a rift over roughly 18 seconds.
- Elevation, its terrain coloring and water drainage respond as deformation progresses. Settlements and heroes retain their map coordinates rather than teleporting with a plate. Existing hand-dug/placed terrain edits remain on their tiles.
- Close game and local host, extract over the current installation, and keep `local-data`, `host.env`, and `runtime`. No new installation; offline solo HTML is included.
