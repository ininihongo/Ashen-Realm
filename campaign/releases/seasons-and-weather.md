# Four Seasons and Weather

Spring, Summer, Fall, and Winter now repeat in every realm. A season lasts four in-game days by default, and the regular 15-minute day is unchanged. The HUD shows the current season, day within it, weather, and temperature.

The realm seed and saved calendar drive the forecast, so reloading at the same time or checking the realm from another player’s browser gives the same weather. A different seed or a later date can have a different forecast. Terrain and foliage colors blend between seasons. Winter snow accumulates and later recedes without rewriting terrain heights or routes. Outdoors, the game renders rain, snow, slanting blizzard flakes, wind, fog, and subtle lightning. The forecast also distinguishes clear, overcast, drizzle, heavy rain, sleet, hail, frost, freezing fog, and heat waves.

Rain replenishes finite water supplies, bushes yield fewer berries in winter, and plants regrow at different rates through the year. Already scheduled plant work keeps its original timing. Existing saves keep their dates, inventory and terrain. This update does not change movement, combat, or town AI timing.

This portable release uses preset NPC conversations and direct preset developer events. It cannot turn on older remote dialogue or wake features. The legacy hosted Site has not been changed.

Use **Realm → Game options → Time and environment** to adjust season length, weather intensity, or seasonal plant effects. Changing season length preserves your current position within the season. Setting weather intensity to zero disables waves of precipitation and windy, cloudy effects; the seasonal palette and winter ground cover still cycle.

## Quick check

1. Open a current save and check the season, forecast, and temperature in the map header.
2. Close and reopen a local save. Verify that the same date and time give the same forecast.
3. For a quicker test, use a disposable realm with one-day seasons and three-minute days. The season should cycle through all four and return to Spring.
