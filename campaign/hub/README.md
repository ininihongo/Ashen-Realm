# Public Ashen Hub
This directory is the public quest channel for Ashen Realms. The game reads `quests.json` only after the local realm host opts in. This catalog is authored content, not a player save or executable update channel.

- Keep stable IDs for existing quests. A hero can complete a given ID once. Changing a file does not rewrite quests that have entered a journal.
- Each quest uses one supported kind: `supplies`, `scout`, or `hunt`; use `giver` to select leaders, residents, or either. The game chooses an in-world destination for expeditions and hunts.
- Use short text, sensible delivery amounts and journeys suitable for the starting settlements. Do not embed links, user data, credentials, or scripts.
- Update the revision for each content batch. Keep the catalog within 160 records and 64 KiB. Prefer retiring stale entries over assigning new IDs to identical quests.
- Before committing, run `node test-hub.mjs`. Changes to game logic still require a portable patch; a catalog pull cannot execute code.
