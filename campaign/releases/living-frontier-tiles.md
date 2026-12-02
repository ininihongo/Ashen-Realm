# Living Frontier and Tile Foundations

## Update
Close the old host. If you already have the Windows Portable edition, extract the **Frontier and Foundations Patch** into the existing game folder and allow the source files to be replaced. Keep the bundled runtime, `local-data`, and `host.env`. If you are installing fresh, use the full **Ashen Realms - Windows Portable - Frontier Update** ZIP.

## Settlements
The continental layout had left the opening region largely empty: the old towns were widely spaced and only populated within about 20 tiles of the player. Local realms now have a deterministic starter district with connected roads beginning near the clearing. Existing continental sites stay where they were. On an older save the update avoids existing buildings, claims, and walls; a heavily built-up start can have fewer new settlements.

Open **Quests → Travellers’ leads** to find the starter communities. The fog still clears as you explore. NPC towns remain active during play: their builders walk to new plots, scouts bring back surveys, and envoys physically return to ratify alliances. Allies won’t declare war on one another while the treaty is in force. Rival towns can muster and march to war. **Town ledger → World chronicle** shows known factions, active expeditions, and treaties. Worlds do not advance while the host is closed.

## Dig and build
- Shift-click a tile to select the ground, including beneath a map object; press **E** and choose **Dig** or **Fill**. Digging lowers that tile by 0.1 and yields one dirt; filling raises it by 0.1 and uses one dirt. Adjacent tiles, including those in the same chunk, are unchanged.
- Buildings are checked across their entire footprint. The difference from the lowest to highest tile must be 0.15 units or less. The placement preview highlights the tiles and turns red on uneven ground. Larger buildings and upgrades may need more ground prepared. Existing buildings are not moved or removed.
- Old chunk-height changes stay intact. New digging is applied separately as a tile-level adjustment. Quakes and tectonics can still alter larger areas.

## Verification
The regression suite checks multiple world seeds, road connectivity, save migration, NPC construction and physical expeditions, alliances and war, exact tile edits, shared multiplayer updates, and rejecting uneven foundations. The Windows Portable release still requires no Node.js installation, GPT login, or radio checks.
