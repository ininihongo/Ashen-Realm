# Responsive Frontier

Living Factions exposed two avoidable costs: people were repeatedly scanning distant buildings while finding a path, and offscreen construction or foot traffic could cause the renderer to rebuild the visible land and water geometry. The new build indexes nearby structures during each simulation step and limits redraws to changes that affect the buffered view. A local-host save still uses the same disk format, with faster compression for larger saves. The Controls panel now tracks world-step cost separately from drawing time in solo play.

NPCs, enemies, combat, and water still advance. Workers without a nearby resource recheck shortly rather than searching empty ground every step. Abandoned expedition supplies stay where the party was, not where it was supposed to go.

## Building from your stock

1. Open **Build** and stake a site as before. The bill takes available resources from your own settlement's storehouses, nearest first, then the rest from your pack. It does not take stock already reserved for trade.
2. Stand beside the stakes to work, or let an available resident walk over and help. The building is not available until the work is done. Higher tiers require more labor. The ledger lists active sites, and facing a site and pressing **E** shows its progress.
3. Cancelling a site leaves the materials on the ground there. Self-crafting still uses materials in your pack. Existing buildings stay finished, and unfinished site materials travel as recoverable cargo if a charted world is annexed.

Tent roofs are cloth, supported by poles and guy ropes. Their interiors still open to view when approached.
