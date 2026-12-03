# Frontier radio and combat overhaul

## Dungeon Master radio
- **Game rules** replies automatically without any account. **Manual** keeps the private Dungeon Master code available to roleplay in ChatGPT.
- **Project AI** is an opt-in server mode. When the operator configures it, radio requests are saved and answered asynchronously through the OpenAI Responses API; movement does not wait on the model. The server validates suggested quests, job assignments and messenger decisions against the real source and game state. It falls back to the game rules on errors or rate limits.
- The [public source and story catalog](https://github.com/ininihongo/Ashen-Realm) is linked from the Realm menu. The game reads its validated lore and reusable rules. Personal conversations, credentials, and live campaign state remain outside the public repository. Setup and privacy notes: [radio setup](../radio-setup.md).

## Player controls
- Left click selects; it no longer starts walking. Move with WASD. Dedicated **Walk there** buttons can still set routes.
- See **Controls** in-game for combat commands and current bindings.

## Verification
The tests run the real Worker request handler and game simulation. They cover the ordinary rules mode, disabling an unavailable provider, background responses with mocked OpenAI I/O, repeated requests, cooldowns, and validation of proposed campaign changes. This release has no paid model credential configured.

## Continental realms
Start a fresh realm for the new geography. The old and new ranges overlap near some settlements; at the far end the gaps are roughly an order of magnitude longer. Existing worlds keep their map. Cities can have several neighborhoods and more than thirty structures, and lots have angled doors with approaches aligned to curving roads. Natural resources do not spawn in the allotted footprint or setback of new roads and buildings. Player construction requires worksite clearance first; road crews can clear an obstructed stretch while working.

## Combat
- **Space** winds up an attack using the hero’s heading, not the current selection. A melee swing can miss. With a melee weapon, hold **Q** to block from the front and release it to attack. Melee enemies can block too.
- Arrows and bolts travel on fixed courses and can be intercepted by terrain or another unit. Magic uses traveling fireballs, **H** for Heal, and **R** for a Shield that absorbs missile damage until exhausted. Equip a magic weapon to cast.
- Hostiles can target townspeople as well as soldiers. Some residents are assigned to standing watch and patrol before an attack. This release does not add a new inter-town war planner.

## First playtest
1. Click on a point and confirm the hero stands still. Move with WASD, face away from a hostile and swing, then face it and try again after the cooldown.
2. Hold Q while facing a melee enemy. Equip a bow and watch a shot keep its direction when the target moves. Equip a wand and try fireball, Heal and Shield.
3. In a fresh realm, compare the journeys under **Quests → Travellers’ leads** and inspect the doors along the curved roads. Try a footprint on a bush, then cut it and try again.
4. Choose **Realm → Game rules**, send a Radio question and confirm a reply without opening ChatGPT.
