# v16 · Living Frontiers

## Playtest

1. Open **Display**. Try Windowed, Borderless Window, then Fullscreen. Set Custom to 1280×720. The world keeps its aspect ratio and the pointer still selects the tile under it. Esc exits native fullscreen. The setting changes the render size, not the monitor's operating-system resolution.
2. Fight with Space using melee, ranged, and magic equipment. Verify immediate attack feedback, a miss when facing away, and directional Q block. Strafe away from a shot; damage, ammunition and mana are still confirmed by the server.
3. Explore a fresh distant city. Look for an irregular perimeter and open road gates; some cities have layered districts. In the **Town ledger**, watch discovered active settlements commission construction, form armies, and record conflicts. Over time, look for goblin camps with physical raids and splinter outposts.
4. In a cloud realm, open **Realm → Players & developer options**. Give the guest access to the private Site separately. Copy the intended single-use invite, then give it to the guest. They sign into the Site as themselves. A guest can bring a copy of the hero from an owned cloud realm; changes in either realm do not modify the other.
5. For **Player + world**, use an owned cloud realm as the source. The host opens the player list and approves the annex. The host's chart and the source save stay intact, and the new charted territory is ocean-separated. The annex coordinates appear in the party menu.
6. In the host player list, grant just one power. Make sure the guest cannot use other powers. Enable ghost mode and compare the view as the host and as another guest. Test kick and ban only with a disposable account/realm. A developer cannot moderate another developer or the host. Revoke a guest’s DM permission before resolving an event; the request cannot apply afterward.

## Boundaries

- An unbounded procedural world has no finite edge. The transfer attaches a bounded charted region (up to 3,072 tiles per side, including its coast), preserving saved terrain, settlements, residents, roads, walls and stock. A 48-tile ocean collar separates it from the surrounding host terrain. Up to eight independent annexes are supported. Oversized, nested or busy sources are rejected rather than partly moved. Active missions, existing alliances, and private journals do not transfer. Tides and local geological events still run; moving whole continents is not implemented.
- Party progression, inventory and player-authored journals are kept in the host's private cloud save, not published to this repository. The repository contains game code and shared campaign content, not visitor identities, private radio, credentials or stats.
- The default game radio runs on rules. Free-text developer requests require Manual radio or a configured project OpenAI provider. Manual requests do not automatically wake a personal assistant. Direct events run through the validated game rules and don't depend on an API key.
- Existing settlements keep their current buildings and walls. New settlements and growth show the new shapes. World simulation advances while someone is actively playing, not around the clock.
- Fullscreen availability depends on the browser and embedding. If native fullscreen is blocked, use Borderless Window. Custom render dimensions are capped at 4,096 per side with a total cap of 8,847,360 pixels.
