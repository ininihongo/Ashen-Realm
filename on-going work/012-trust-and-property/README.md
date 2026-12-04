# 012 · Trust, property, and multitouch

**Companions.** Speak to a resident, then complete their quests or offer a
gift from your pack (one per resident per realm day). Ordinary residents
need 30 favor, employed residents need 65. Leaders, guards, and workers
with active responsibilities can still refuse. When a worker does join,
they resign and leave settlement cargo behind, keeping personal gifts.

**Private property.** Don't withdraw goods or pick up belongings you don't
own. Legitimate purchases, your own belongings, and neutral loot remain
available. An assigned resident's bed is private, even if you govern the
town. To keep a bed for yourself, choose **Reserve as my home** on an
unassigned house or tent you own. Explicit public beds still work.

**Locked doors.** Click or tap a locked door, or use the usual interaction
key. **Knock** brings an available occupant to the door: wait until they
arrive, then press **Talk**. **Pick lock** consumes one lockpick and unlocks
the door so you can open it normally. **Break down door** uses normal
melee swings and can take several hits. Forge two lockpicks at a smithy
using two ore and one charcoal if you meet the skill requirement. Buy them
from a vendor if the settlement has stock in its storehouse.

**Touch.** Steer with one finger while another taps the map to attack,
gather, select, or interact. Releasing a tap doesn't stop the joystick.
Opening a dialogue or other modal pauses movement. Mouse and keyboard
controls are unchanged.

The browser preview upgrades existing saves in place, without a migration
or a new save. The stable release and standalone public campaign are untouched.

## Rebuild and verify

From a disposable checkout:
```sh
git apply --include='source files/public/realms/*'   'on-going work/006-living-shorelines/living-shorelines-source.patch'
node 'on-going work/012-trust-and-property/build-012.mjs'   'source files/public/realms' /tmp/realm012
```
Run the favor, property, and lockpick tests with the generated `realms`
directory as the first argument. The browser tests take a Chromium CDP
endpoint, disposable preview URL, and absolute path to generated
`realms/sim.mjs`. Don't run them in a browser profile used for real saves.
