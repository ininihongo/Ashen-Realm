# Preview 038: Smoother Terrain

Orthographic 3D retains nearby explored ground meshes and GPU buffers, reusing
the overlap as the view moves between chunks. Exploration, digging and
seasonal changes still refresh affected terrain. Both views reuse bounded
caches of unchanged procedural terrain samples; no world or save rules changed.
Water, roads and resource details keep their existing rules.

**X** opens the spellbook. **Shift+C** still orders the selected company to
charge. The menu button works as before.

Restart the usual host or reopen the browser build online. In Orthographic
3D, walk or pan across a chunk boundary and return along the same route.
Repeat in Classic 2D. Dig at a boundary to confirm both sides of the slope
update, then press X and check that C no longer opens the spellbook.
