# Ashen Realm campaign records

Public source repository: `ininihongo/Ashen-Realm`. The public repo contains the tested source and authoring assets; the existing Site keeps its own deployment source and live database. No GitHub credential belongs in the browser, the room, a script or this repository.

## Sources of truth

- **Git:** reviewed world rules, event schemas, reusable event plans, dialogue profiles, DM decisions and privacy-scrubbed outcome exports. Import versioned content asynchronously; validate it and retain the last known good revision if GitHub is unavailable.
- **Realm save:** authoritative state, frame/position data, NPC custody, finite resources, town changes, and the outstanding ordered event queue. GitHub is never in the render or movement request path. Do not copy access codes, account IDs, player radio transcripts or per-frame coordinates into Git.
- **Dungeon master:** an asynchronous reader/author, not a second movement client. It may read Daedalus's local reports and post replies or authored hooks; the game executes validated data, not arbitrary remote scripts. NPCs and event actors keep executing from local world state if nobody checks the radio. A radio message is durable but does not by itself wake ChatGPT.

## Event contract

Plan before execution: stable ID and seed context, origin, named roster, material quantities, destination, ordered phases, and expected outcomes. A plan is immutable once actors start. Store progress and outcome separately; record actors who stayed, returned, were defeated, or failed to arrive. A replay or retry must not spawn a second roster or move cargo twice.

The baseline script sequence is assemble → load → outbound → resolve → return → unload. Towns, parties and earthquakes should be referenced by ID instead of inferred from display names. Generated plans must pass custody, path, proximity and permission checks just like player commands.

## First director release

- Daedalus remains a visible, autonomous steward. The DM code can read local observations, answer queued NPC questions, or author a local NPC quest, but it cannot move a character or count as a connected player.
- Settlements materialize seed-based footprints, residents, commerce, a leader and territory. Indoor services require entering via the marked door. Generated residents can work, sleep indoors, and visit the market. Players can add a Gatherer to feed an existing storehouse chain.
- The running game saves phased gatherings, surveys, and construction events. Exports in the town ledger include ordered event plans and outcomes, founded/expanded towns, quest lifecycle events, and terrain changes. Do not export raw private radio transcripts.
- Ground sculpting changes a chunk by 0.1 height and conserves dirt; engineering demands a reasonably level foundation. Water availability is finite per cell with tides, a simple rainfall/runoff model, and slow plate-boundary height changes. These are a game simulation, not a continent-shape fluid dynamics model.
- Campaign import uses a small read-only allowlist: the game separately checks `campaign/hooks.json` from a fixed public URL without a GitHub login, validates its schema, and stages only title and premise fields for future plans. Existing events remain pinned to the pack used when planned. GitHub failure keeps local rules. Test fixture verifies this contract; a hosted refresh requires separate verification.
- The public GitHub repository does not yet receive a commit for each live realm event automatically. The durable in-game journal is authoritative and exports sanitized data for batching. The DM adapter can export pages, without changing the game clock or avatar. Do not automatically publish anyone’s private realm progress now that the repo is public. Use neutral release notes and authoring packs for public history; only publish sanitized world facts the player chooses to share.
- Remaining: broader multi-faction war, independent rivals and ambush variation; longer settlement economy and terraforming QA; deeper geological and hydrology simulation. Road/path scheduling and other game rules remain independent from GitHub availability.

## Job definitions and correspondence

The public catalog can declare reusable planting jobs. A job has an ID, display label, batch size (1–10), and the ordered step list `take-seeds, find-woodland, plant-seed, repeat`. A resident carries physical seeds and plants only on clear, owned woodland tiles. The private campaign journal remembers job assignments and diplomatic outcomes without publishing transcripts. See [Director II](releases/director-2.md).

For the automatic radio provider, operator opt-in, and how public content differs from private realm saves, see [radio setup](radio-setup.md). Edit and review reusable story hooks in [hooks.json](hooks.json), then increment its revision. The running game loads only bounded, validated content; state changes remain in the private realm.
