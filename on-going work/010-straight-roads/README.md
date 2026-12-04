# 010 · Straight Roads (browser preview)

Roads and flat bridges share a continuous centerline. A shallow diagonal
no longer changes heading every time its tile path alternates between a
straight step and a diagonal step. Both Classic and Relief use the same
half-span endpoints. Actual bends and intersections are retained, as are
existing road tiles, materials, jobs, and route ownership.

Bridge collision, bank transitions, and Relief picking use the same
straightened deck. The deck stays level across the water and has no rails,
posts, or ramps drawn as separate props. Overlapping tiles still support
walking when the visible deck crosses their corners. On a road order, a
straight survey line supplements the existing green/red tile check.

The fix also applies to existing roads in browser saves. It doesn't
rewrite saved tiles or routing data. The standalone browser preview is
updated; Windows portable hosting, stable source, and campaign are untouched.

## Test in a realm

- Compare an existing shallow diagonal in Classic and Relief. Its intended
  corners should still be there, but the intermediate zig-zag should be gone.
- Place a road in a 2:1 or 3:1 direction and check the survey line. It should
  retain normal tile validation and materials/labor.
- Walk an oblique timber or stone bridge from both banks and verify it is
  still flat across the water. Reopen the realm and cross again.

## Rebuild

From a disposable checkout, apply the prior browser base's engine patch and
build to an empty location:
```sh
git apply --include='source files/public/realms/*'   'on-going work/006-living-shorelines/living-shorelines-source.patch'
node 'on-going work/010-straight-roads/build-010.mjs'   'source files/public/realms' /tmp/new-age-straight-roads
node 'on-going work/010-straight-roads/test-straight-crossings.mjs'   /tmp/new-age-straight-roads/realms
```
The centerline regression checks arbitrary slopes, shared seams, T-junctions,
world chunk boundaries, physical crossings from both banks and reloads.
