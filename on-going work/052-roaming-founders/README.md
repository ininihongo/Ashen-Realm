# Preview 052 · Roaming Founders

Distant terrain is drawn in small batches. The renderers prioritize the
current view and reuse existing artwork when the camera moves. This is
visual loading only: terrain, water and actors still run in the same realm.
Classic uses 4×4 explored-tile batches. Relief draws the immediate
camera area first and spreads distant terrain and scenery across frames.
Low Power gives distant drawing a smaller budget. Already-loaded water
continues flowing and unexplored areas remain hidden.

The Field Guide now opens after one second of steady hover or keyboard
focus. It still dismisses when you move away or click.

## Chieftains and camps

Orc chieftains are spellcasters. Their traveling companies forage for
food and water, rather than gaining free supplies. A chief with enough
living Goblin followers (six to eight, depending on the band) can lead the company to a neutral camp site.
The band can fight on the way. Goblins gather and build; the Orc troops
protect the company and its camp. The chieftain remains its magical leader.

## Playtest

1. Pan or zoom across surveyed land in Classic and 3D. Newly visible land
   should fill in nearest first rather than all at once. Try this with
   water and moving actors nearby. Compare Standard and Low Power.
2. Hover an inventory item without clicking. The card should appear
   after one second and dismiss when the cursor leaves.
3. Watch a roaming band led by a chieftain. Fight nearby or follow it to
   watch the chief cast, the band gather supplies, and Goblins work on a
   chosen camp while Orcs defend. Small bands should not found a camp
   until they have enough Goblin workers.
