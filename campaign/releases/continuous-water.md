# Continuous Water

- Connected wet cells exchange pressure and move available water in a shared pass, including across world chunks. Tile-to-tile transfers use the same starting snapshot. An upstream flow no longer stops a downstream tile from releasing the water it already held. New arrivals cannot jump a second tile in the same pass.
- Real water remains individual, conserved voxel layers. Wet channels can join, break into branches, or become separate pools when an edge dries. Terrain, dams and closed edges still stop transfer. A pressure pulse can continue across an open channel beyond the local particle-detail range.
- The renderer blends between water snapshots rather than snapping to each new height. Joined surfaces keep the same corner vertices across rendering batches; rising shorelines are clipped against land. No extra simulation ticks or cosmetic water volume are required.
- The simulation reuses terrain geometry between steps and prioritizes the strongest active wave fronts under a fixed work budget. It does not step every cell of an infinite ocean at full resolution.
- The patch is cumulative. Close the game and local host, extract over the current installation, and preserve `local-data`, `host.env`, and `runtime`. The replacement offline HTML is included. No new installation is needed.
