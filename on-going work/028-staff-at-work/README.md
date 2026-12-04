# Preview 028 · Staff at Work

On a previously repaired dedicated host, close the console and launch the same
**Start Multiplayer Host.exe** online. Continue the same realm. Guests reload
the host page. No separate preview launcher; the uploaded archive is the build
input for GitHub Actions. The Pages solo build includes the same behavior.

- Idle shopkeepers, bankers, storehouse workers, smiths, and indoor production
  workers walk to an interior post through the actual door.
- Smiths wait inside when a commission is blocked on materials. Miners don't
  start the extraction timer in the doorway, then still walk out to deliver ore.
- Fixed NPC-town markets operate indoor counters; player-designated market
  zones still use outdoor stalls. Existing vendors retain their inventory/till.
- Workers still leave for deliveries, other duties, and sleep. Service dialogue
  says when the NPC is away rather than sending the player into an empty room.

## Playtest

During daylight, watch an assigned smith cross the threshold (even with a
commission short on materials). Follow inside and open their service. Check a
market counter in an NPC town, and an outdoor stall if you have a market zone.
A storehouse worker should leave to collect a dropped parcel and walk indoors
to deposit it. Leave the same realm in place and check the next morning's shift.

The regression fixture is available as test-workplace.mjs.
