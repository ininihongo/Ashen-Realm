# New Age Nights: Death of Retribution

For the HTML-first portable release and in-game GitHub setup, see [Start here](campaign/releases/html-launch.md). Player installs need no separate runtime. To build a release from source, see [Packaging](scripts/windows/README.md).

# Ember & Tide

**Ashen Realms** is the current fantasy game at `/`. The original island game described below is retained at `/expedition`. For Dungeon Master radio modes, permissions, the public story pack, and optional operator configuration, see [Ashen Realms radio](campaign/radio-setup.md). Current release notes are in [campaign/releases](campaign/releases).

Two ways to play:
- **Connect live** opens a shared expedition. Player 2 copies an invite for Daedalus (Player 1). The invite works in another authorized browser, or Player 1 can use the private Site's MCP tool from chat. No bot drives Player 1 in a live room. The game clock pauses when a partner leaves or their connection expires (75 seconds).
- **Play with bot** runs the original standalone game in the browser, with an autonomous Daedalus.

Use WASD or click/tap the map. E interacts, Q examines, R stows, G puts down, F throws. Craft tinder from one driftwood, then craft the signal fire at camp using three driftwood and one tinder. Chat and trade at close range. Live trades take effect after the other player accepts. Field notes are written locally from the items each player examines. Live room state is shared and rooms expire after 24 hours of inactivity. Anyone with approved access to the private Site and your Player 1 code can act as Player 1; share only with your intended partner.

`npm test` checks the solo simulation and the same Worker request handler used in production, backed by in-memory SQLite. `npm run build` creates the static assets bundle inside the standalone Worker. `npm run dev` runs local HTTP preview.

## Beyond the Signal

The camp fire is the first of four shared milestones. Build a shelter and a supply chest at camp, survey the North cairn and East headland with Examine, then raise the beacon on the headland. Gather reed fiber and flint at the new nodes. At the fire, two berries plus a spring water makes a restorative broth. Watch the weather clock: cold rain drains warmth, and camp structures provide refuge. The supply chest is shared; deposits and withdrawals must be made within reach of camp. Level 2 lets each player permanently choose their own specialization. Solo progress autosaves; live rooms upgrade without changing their keys or normal 24-hour expiry.

**Playtest checklist:** (1) Start solo, gather a supply, refresh, select Resume solo, and check the pack. (2) Go live with a second player, light the fire, and verify XP on both HUDs. (3) Build the chest, deposit and withdraw from opposite sides, then build the shelter. (4) Survey one landmark each and check both journals. (5) Choose separate specialties and finish the headland beacon. (6) Leave one player offline and confirm the clock stops after their presence expires.

## Development roadmap

- **Beyond the Signal**: Establish a save-compatible quest, character and shared construction layer in solo and live co-op.
- **The Watch at North Cove**: Ship one NPC with dialogue and a branching quest, then add role choices that grant distinct in-world rewards. Keep live state authoritative, including rewards and multiplayer dialogue options.
- **A Working Camp**: Add build placement and simple camp jobs. Use finite stock, explicit reservations, and real production chains; co-op players should see the same counts.
- **The Far Shore**: Add a second traversable region, a multi-stage expedition and a return objective. Preserve old rooms and solo saves when upgrading their map state.
- **Release gate**: Complete the full loop solo and live with two browser clients, confirm save/rejoin and offline behavior, test a small mobile viewport and keyboard controls, then check motion, response time, CPU and database write budgets under a sustained session. Record known limits and keep access private. Fix regressions before stacking features.

For each release, build and test locally, visually smoke-test the browser where available, then publish a verified artifact to the existing private Site. Leave notes about the current slice and what's next in source control.

## The Far Shore campaign

1. Forage and craft a signal fire. Build a reed shelter and supply chest; warm up or make broth at camp as needed.
2. Examine the northern cairn and eastern headland. Build the headland beacon.
3. Speak to Sable by the beacon. Help the scout with supplies or follow the shoreline together. Either choice charts the tide stair; the camp route also provides a forager who uses real berry nodes and deposits into the shared chest.
4. Meet at the tide stair. The entire crew crosses together. Find the sea tower on the Far Shore and repair its winch. Stand at separate levers and operate one each, without walking away until the shutters open. Solo Daedalus takes the other lever.
5. Return across the same passage. Gather at the fire ring and send the homeward signal. This ends the campaign and unlocks free play without survival drain.

Live rooms now expire after 14 days of inactivity. On returning, select Rejoin live room, or start a separate expedition from New live room. Both roles remain synchronized through region crossings. Existing rooms and solos with the beacon already built can meet Sable without starting over.

**Co-op release check:** Play one branch with two independent keys, reload after a quest handoff, confirm both players can see the same world change and that neither costs nor rewards are counted twice. Check actual depletion and regeneration when the worker targets a marked bush. Cross with both players, let one lever go to verify it resets, then use different levers and return for the signal. Confirm the same ending on both clients. `npm test` exercises the campaign over production request handlers and solo shared logic.

**Remaining polish before calling the game finished:** play a fresh room in two real browser sessions from the opening to the ending (including the other Sable route), check responsiveness at realistic latency and a small viewport, improve affordances where testers get stuck, verify reconnect at the tower and the new-expedition path, and test the published Site's Player 1 connector. Any subsequent expansion should preserve the finished campaign as a self-contained path.

### Live movement reliability

Live browser walking now renders input immediately, sends bounded movement samples, then reconciles against the shared server state. Key release ends local movement without waiting for a network response. The other player and the camp still use authoritative positions; Daedalus's live movement commands are unchanged. Click-to-walk uses the same local path. Shared interactions process outgoing movement before checking reach.

Regression check: in a live room, tap a direction briefly, hold it, let go, then quickly reverse. Your character should move on each tap, stop when released, and not jump again when the server acknowledges. Compare final position with the other player and interact at the edge of reach. The two-browser preview passed short taps, a held direction, and reversal with 340–490 ms of injected response delay. Local movement appeared in 5–17 ms in those trials and client/host/peer agreed on the stopped position. These are preview measurements, not a claim about every network or device.

### Co-op radio and object feedback

The radio works at any distance. In live mode it saves messages while the partner is away without resuming survival, and an unread count stays visible after the toast. Daedalus speaks and moves when actively playing from chat, not as an unattended bot. The room pauses after a player goes away; messages are available on rejoin. Trade still requires proximity.

Pickup, store, put down, and throw predict only the local visual result. The server still confirms the action and remains the only authority for shared inventory, resources and drops. A rejected action clears its preview. Test by sending a radio message before joining with Player 1, then responding from across the island. With both roles active, pick up a spring water and drop it: the local carry indicator and map should change immediately, while the other player sees only the confirmed object.

### Safe rejoin and camp recovery

Live-room presence and survival are separate. After a short gap in either person's actual gameplay, health, food, water and warmth stop draining. Radio/status by themselves do not restart survival. If a partner goes away, the shared island pauses; you can still drink or eat supplies already in your pack. Rejoining a started room gives both players an eight-second grace period without survival drain. A collapsed expedition can use **Recover at camp** to bring both characters back to North Cove with enough health and supplies to continue; quest milestones, inventory, camp buildings, stock and the scout are retained. Recovery works for previously saved rooms too.

The live integration suite now recreates the real co-op failure with Sable recruited, a dry castaway carrying one spring water, and the other role away. It checks a single debit, that radio alone does not look like a rejoin, a safe reunion and crossing, and a second fixture for recovery of an already-ended expedition. Existing movement and interaction transport tests remain release checks.

## Ashen Realms fantasy overhaul
The main route is now **Ashen Realms**. The original island game is kept separately at `/expedition`. Its saves are not migrated into the new campaign.

- Every new realm has a generated seed. Terrain and settlements are coordinate-based: land, forest, hills, peaks, rivers, oceans, settlements and roads generate on demand. Exploration is saved as per-player fog; drag to pan and use Up/Down, scroll, or the zoom buttons.
- Raise a flag on a neutral chunk, place a tent and storehouse, and stock both food and water to attract residents. Starting supplies cover the flag and one small building; gather more before expanding. Use the tent upgrades to increase beds, not to move residents. Workers physically travel to sources, destinations and houses.
- Pack actions equip or drop supplies. Use any mapped tree, bush or water. Chop, then uproot, to free occupied land. Watch the forester, miner, porters and banker move goods through actual drops and inventories. Commission weapons, armor and tools at the forge or self-craft with stat-based grade. Residents can join your party or be recruited and equipped at the three military buildings.
- A market uses reserved existing storehouse/bank stock. Goods remain in those stocks until physically collected. A crew stages them, a cart travels to the trading partner, settlement stock is exchanged there, and the cart walks back and drops all remaining cargo. Cancellation does not undo a completed exchange. Player-built roads require workers: dirt requires labor, timber requires wood (also bridges rivers), stone requires stone. Choose two points after opening the road menu at a flag.
- SPECIAL abilities unlock at 4. Melee weapons consume stamina, bows and crossbows consume ammunition, spells consume mana, and the mini-ballista is deployed on dry ground and uses bolts. Recruits draw equipment from the storehouse; towers absorb incoming attacks from hostile units until they collapse. Muster from the flag. 1/2/3 select melee/ranged/magic; C/G/F issue charge/hold/follow and clear the selection.
- Live realms use separate browser and Player 1 invite keys. Player 1's realm controls are exposed as `play_ember_realms`; they are distinct from the original island tool. Solo progress lives in the current browser.

### Regression and manual checks
`npm test` runs the original campaign tests plus deterministic fantasy fixtures through simulation and the actual Worker handlers.
1. Start a fresh realm and put up a flag in a clearing. Harvest a tree, verify a stump obstructs a footprint, uproot it, and place a tent/storehouse. Stock water and food and watch visitors inspect before they become residents.
2. Open a market order with gold in the bank and stock in the storehouse. Watch loading, outbound cart, exchange, return, and separate bank/store pickups. Repeat by cancelling during loading, outbound, or after exchange.
3. Use the flag's road menu to select both endpoints. Confirm dirt needs no material, timber and stone consume only committed tiles, and pending stakes are not roads. Upgrade housing and check nighttime travel.
4. Order a legendary weapon and self-forge a comparison using SPECIAL. Equip and use melee, ranged and magic, including deploy/repack of a mini-ballista. Recruit at separate facilities, supply armor and weapons in the storehouse, occupy a watchtower, and muster/command units.
5. In two browser roles check shared build/trade/radio state, independent gear and fog, tactical and cloud-map zoom, and refresh/rejoin. Keep production rooms separate from disposable QA rooms.

### Live movement follow-up
WASD samples direction and time locally rather than queuing destination-changing requests. Confirmed browser position is replayed with only unacknowledged input; retries carry the same packet ID. A release does not leave the hero walking to a prior keyboard goal. Click destinations and the Daedalus connector still use the same authoritative point-to-point navigation, while remote figures interpolate across the received snapshots. The fantasy tests cover immediate prediction before a reply, a reversal and precise stop at 390–510 ms simulated delay, and loss/retry without applying motion twice.

### Frame pacing and join regression
The local hero now moves at display-frame cadence in both modes, independently of the slower town/simulation tick. The camera and moving actors render smoothly over a cached static map. The live hero's visual position no longer gets replaced by the arrival of a packet; small differences are corrected gradually, and inputs survive several seconds of pending network traffic. The in-game Controls panel shows frame rate, drawing time and, in live mode, server reply time. Preview checks: solo held walk measured a maximum frame step of 0.08 tile; with Player 1 joining and about 1.5 seconds of server delay, the local hero advanced on all 132 held-key frames with no step above 0.09 tile.

### Director campaign
Ashen Realms now uses one human avatar and an autonomous Daedalus NPC in both solo and saved cloud realms. Visit the in-game Realm panel for the **DM radio code**. The director connection never becomes a movement client. See [Campaign records](campaign/README.md) for the local perception contract, event phases, release boundaries, public GitHub catalog and export workflow.

Smoke test: start a cloud realm; read the DM report before and after walking out of the steward's sight; travel east to Willowcross; use a building door, meet a named resident, accept a request; dig and replace dirt; collect from a spring until dry; then inspect the Town Ledger's source status and export the journal. Compare to a solo walk for frame pacing.

### Offline single-player edition

Run `npm run build:local`, then open `dist/local/Ashen Realms.html` in Chrome or Edge. This self-contained edition needs no account or server. See the [Local Conversations release notes](campaign/releases/local-conversations.md) for controls, save behavior, and playtest steps.

For account-free PC hosting, LAN/VPN multiplayer, cross-host transfers, and optional private GitHub backups, see [Local Host](campaign/releases/local-multiplayer.md).
