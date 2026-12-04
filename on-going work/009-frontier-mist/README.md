# 009 · Frontier Mist (browser preview)

In **Display → Distance fog**, choose Standard, Low-power (closer fog),
or Off. Explored ground fades into mostly opaque mist around the hero;
unexplored ground remains dark. The far-out strategic map keeps the
existing overview and exploration mask. The mist rolls gently without
moving the world or revealing new territory.

Behind the fog the browser skips animated actor poses, detailed foliage
and props, project effects and distant water presentation. It keeps basic
terrain visible through the mist and batches the cached scenery. The NPC
simulation still runs the same jobs, travel, combat, inventory and door
rules. Its road and resident lookups reuse per-tick indexes rather than
repeatedly scanning the whole world. The simulation does not pause when
the player looks away.

## Try it

1. Open the browser preview online and wait for the update, then reopen.
2. In Display, choose Low-power. In either Classic 2D or Relief, distant
   explored scenery should fade; unexplored tiles should stay dark.
3. Walk towards the mist and confirm the foreground stays clear. Zoom out
   to the strategic map, then back in. Change Off to compare.
4. Start or continue a disposable test realm offline. The new setting is
   browser-local and doesn't migrate or change a realm file.

## Reproduce the build

From a fresh browser-preview checkout (do not patch the stable branch):
```sh
git apply --include='source files/public/realms/*'   'on-going work/006-living-shorelines/living-shorelines-source.patch'
node 'on-going work/009-frontier-mist/build-009.mjs'   'source files/public/realms' /tmp/frontier-mist
```
The build reads the unchanged 007 launch and touch files and writes a new
asset manifest; the GitHub backup work remains a separate staging branch.

## Validation

- `node test-sim-equivalence.mjs /path/to/base/sim.mjs /path/to/generated/sim.mjs`
  compares the entire authoritative realm state on two deterministic seeds.
- `node test-fog-browser.mjs <CDP endpoint> <preview URL> <generated sim.mjs>`
  uses a fresh Chromium profile to check the Display toggle, culled work,
  dark unexplored tiles, and preserved strategic zoom. Use a disposable
  profile; it replaces browser-preview test data.
