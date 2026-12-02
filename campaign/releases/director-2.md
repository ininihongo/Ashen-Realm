# Director II: Open Doors

## Player-facing changes
- Cloud play batches input and synchronizes changed records, including fog chunks. The browser still predicts your movement every frame. Full sync is reserved for entering a room or when a revision no longer matches.
- Fog sight increases from four to 22 tiles by default, with a 28-tile radius at Perception 4. Discovery remains persistent and does not reveal the whole world.
- Daedalus no longer exists as a physical unit in Ashen Realms. The campaign director can author events, quests, replies, diplomatic outcomes and messenger missions for known settlements without a player connection.
- Select a door, approach, and press E. The hinge swings; walk through it as normal. Use Room opens services, not a separate location. NPC workers and residents approach the same physical doors. Homes can lock at night; select a locked door and press Space within reach to break it.
- Speak at a foreign flag to send a message to its leader. A named messenger walks from their own settlement, opens a conversation when close, and walks home after a director-authored reply and decision. Their town’s relation changes when the messenger reports back.
- Speak to a resident to suggest a job. Director-authored assignments can reuse jobs (lumberjack and gather wood both map to the lumberyard) or assign a validated planting routine.

## Campaign storage and scope
- GitHub is the public home of reusable event and job definitions. The public catalog is read asynchronously; its validation allows only recognized job steps and bounded parameters. It never runs arbitrary scripts from the repository or player dialogue.
- World decisions, dispatch/delivery/return, job assignments, and diplomacy record stable actor/town IDs in the realm’s journal. Raw dialogue, private save data, and access codes are not published to a public repository.
- In-game radio is durable but does not wake Daedalus automatically. The Dungeon Master can answer live during an active ChatGPT session with a current private DM code. A continuously running model-backed radio service and private GitHub write-back are not included. The generic custom-job engine supports the seed-planting routine only; not every freeform job can be compiled yet.
- The director can author messenger plans and allied towns periodically send seeded supply, survey, or hunt requests. An accepted request enters the quest log after the director records the response. Autonomous sovereign diplomacy is not yet included. Furnishings are currently visual rather than separate interactive inventory objects.

## Release checks
- Compare sparse replies against a full sync; force a stale revision and verify resync.
- Walk through an opened market door in the same map, move inside it, and leave on foot. Follow a resident home at night and break the locked door.
- Use a foreign banner and dispatch a named messenger; verify the relationship changes only after return.
- Assign lumber work from two differently phrased messages. Define a planter and verify seed conservation from stock to planted saplings.
