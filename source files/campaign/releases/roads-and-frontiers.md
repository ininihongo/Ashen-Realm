# Roads, Walls & Wide Frontiers

## Town design
Eight supplied town references informed the place-making: an open centre, streets that bend and branch, compact lots with individually oriented front doors, and outer fortifications with gaps at street approaches. The reference images are not distributed with the game.

- Major highways link large settlements where land routes permit; both their width and their route preference are higher. Trade routes gravitate to roads, with room to go around hazards. Existing timber river crossings retain their material.
- Town roads fan from the square into side streets and, in larger settlements, connect some outer arms into loops. Each new lot has a doorway path that leads into the larger street network. Seeded direction and access paths are part of the world state. The door geometry, navigation and render transform use the same orientation.
- Home roads are narrow individual approaches. When a door is immediately adjacent to a town road, a short rendered apron connects the door itself. Buildings in old saves keep their exact footprints and door orientations; the planner retrofits access where there is clearance.
- Repeated civilian NPC travel wears tracks in off-road tiles. Each worn tile is 0.01 to 0.10 units lower; grading its chunk clears both the developed track and pending wear. Constructed roads do not disappear.
- At an owned banner, choose the road class and material or choose a timber/stone wall. Wall runs snap to two-tile post spacing, including corners; residents fetch one matching material per segment and labor in place. Solid segments block traversal only after completion. Leave openings at crossings. Generated towns and cities can have stone perimeter walls with road openings.

## Wide frontiers
Start a new realm for the revised geography. Development stages are seeded per settlement, not a single global timeline: founding camps, growing hamlets, established towns, and flourishing cities can coexist. Regional hubs and smaller settlements are spaced substantially farther apart than previous worlds. Use **Quests → Travellers’ leads** to set a walking destination without revealing the intervening map. Cloud saves can still be resumed from **Earlier cloud realms** after starting another.

The towns remain procedurally generated and cannot guarantee a paved connection over an ocean. Within range of a ground route, a new player settlement may survey a labor-only link from its local roads to the regional network. New foundations do not replace streets.

## Verification
Test exact wall snapping, conservation of materials and labor, solid collision, footpath height and grading reset, rotated doors with connected aprons, seed-reproducible settlement stages and distances, and preserved legacy geography. No new always-on Dungeon Master integration is part of this release.
