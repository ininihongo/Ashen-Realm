# Water Source Fix

The old watershed survey could fill newly visited river and spring tiles immediately. It now discovers terrain without making any water. Nothing is paid directly into groundwater or a dry channel.

New inland water comes from rain after a measured parcel leaves a real ocean cell and travels inland, from previously deposited snow as it thaws, or from a carried and poured water unit. Those units can run downhill, gather in a channel or basin, or return to the sea. Salt water cannot appear behind a blocked coastal sill or dike. The shared sea reserve is finite in the simulation; its budget does not drive global sea-level changes.

Existing saved water and snow are kept; this update stops new unsupported fills rather than deleting existing lakes. The host owns the water budget, and offline solo uses the same rules.

Close the game and local host, then extract over Ocean and Weather. Keep `local-data`, `host.env` and `runtime`. Reopen normally or open the bundled offline HTML. No new install or save reset.
