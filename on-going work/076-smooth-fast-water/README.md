# Preview 076: Smooth, Faster Water

The same surface-water solver now runs at twice the previous rate. The bounded flow beat goes from 0.14 to 0.07 simulation seconds; the coupled wave beat goes from 0.18 to 0.09. The world clock, weather and tides keep their previous timing. Water still uses the finite stock ledger, retains recent inlet directions, and moves in small groups rather than processing an entire front at once.

In 3D, a crest's center moves between its measured positions within each tile. The next update starts from the currently displayed surface and the renderer estimates wave timing separately from changes to the amount of water. This avoids the visible pause between wave frames. The effect does not change collision, water volume, or terrain; shoreline clipping and quarter-size facets are retained. Classic 2D also uses the steadier blending cadence.

Test in an existing realm: zoom toward a moving river or shore, follow a peak across adjacent tiles, and check that it no longer waits and jumps at update boundaries. Compare against Preview 075 at the same location. Try an open spillway and a blocked one to confirm the added speed has not bypassed a barrier.
