# Preview 068: Wells & River Currents

One water item is one bucket. A successful draw removes one stored water unit (0.1 world units), before adding it to the player's or worker's pack. It uses surface water first and finite native supply second. Nearby rain and connected flow can replace what was drawn. A stock of 0.3 in a still puddle gives three draws.

Wells are outdoor settlement structures. They tap connected local freshwater, not an extra infinite reservoir, and favor nearby sources. Gatherers prefer a wet well and can use their existing surface gathering route when it runs dry. You can click or tap a nearby well to draw from the same stock.

The channel solver moves water downhill and meters discharge based on depth, slope and resistance from the bed and banks. Visible downstream direction is derived from physical transfers, not a fixed texture direction. Flooding still requires actual overflow. This is a grid-scale hydraulic approximation.

## Playtest
1. Click or tap a still puddle several times. Check for one Water per draw, a 0.1 drop in the Field Guide, and no draw after depletion.
2. Build a Well near fresh water within your claim. Assign a resident to a Gatherer and watch them draw from the Well. A dry Well cannot duplicate water or supply the settlement by itself.
3. Watch a sloped river bend. The current follows the channel; thin water travels slower than a deeper flow under similar conditions.
