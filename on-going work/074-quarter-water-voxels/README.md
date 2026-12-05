# Preview 074: Quarter-Size Water Voxels

Nearby water in 3D is rendered as a 4×4 lattice of diamond facets per terrain tile. Each facet is a quarter of a terrain tile's width and length. Shared surfaces still join seamlessly and clip against the same banks. The hydrology simulation, tide, water storage, and multiplayer packet format are unchanged.

WebGL draws the smaller facets inside the existing surface triangles, without extra mesh vertices or uploads. The canvas fallback uses real subdivided triangles in a bounded patch. Very distant water remains visually smooth instead of displaying noisy subpixel diamonds. Classic 2D is unchanged.

To test, open a solo or hosted realm in the 3D view and zoom in beside a lake, river, or the sea. Compare the size of the finer surface diamonds with the ground tiles. Pan along the bank and zoom back out to check that the detail fades and the water still joins and flows normally.
