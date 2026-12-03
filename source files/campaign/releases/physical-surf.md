# Physical Surf

- Water above a real outlet now drains along its open downhill reach in the triggering update, crossing multiple tiles without a tick-by-tile wait. Pouring in the last needed layer can release water immediately; rain or a changing outlet can trigger it in the simulation. A closed dam still blocks it. Very long routes continue in bounded batches so the map does not stall.
- Coastal breakers transfer real, conserved water. They draw it from the ocean reserve, wet a short strip connected to the sea, and take it back through that open route during ebb. Cliffs and closed sills stop the flow; water cannot jump a dry gap or disappear if its outlet was blocked. Offshore swell still uses a shared wave field rather than a full deep-ocean calculation at every tile.
- Overflow uses a much shorter display blend. Thin water sheets keep their shallows instead of displaying tall spikes.
- Close the game and local host, extract over the current build, and keep `local-data`, `host.env`, and `runtime`. No new installation. The offline solo HTML is included.
