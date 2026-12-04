# Preview 034: Steady Nearby Detail

In the host-served game's 3D views, nearby trees, bushes, rocks and other
resource nodes now stay detailed independently of the terrain chunk being
drawn. Distance is measured around the player, not the camera. An overlap
keeps scenery from rapidly swapping models at a boundary. Distant scenery
still has a limited detail budget, and low-power and software rendering use
smaller detail bands. Nearby loose resource piles keep their detail farther
out as well; more dropped piles no longer displace the nearest models.

Playtest: restart the normal Start Multiplayer Host.exe, continue a realm,
and walk through a wooded area at the same zoom in Orthographic 3D. Nearby
resources should remain detailed during chunk crossings and short
backtracks. Check the same path in Low-power fog if you use that setting.
The standalone Pages build does not use this terrain-model switching path.
