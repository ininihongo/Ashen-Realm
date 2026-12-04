# 011 · Contextual taps (browser preview)

On mobile, a tap acts on what is under the finger. A hostile gets a normal
aimed attack with the equipped weapon or readied spell, subject to range,
cover and cooldown. A nearby friendly NPC opens dialogue; a door toggles.
Resources still gather on tap, and other objects use their normal action.

Bare terrain only selects that tile. Use **☰ → Use selection** (or the
Use terrain button) to open its interactions. Unexplored terrain is not
revealed. Holding one finger and dragging is still the movement joystick.
Mouse and keyboard clicks and existing save data are unchanged.

## Device check

In both Classic 2D and Relief 3D, tap bare ground, a nearby enemy, a
friendly NPC, an unlocked door twice, and a resource. Check that selection
opens only when requested, and that a drag moves without attacking.

## Rebuild

From a disposable checkout:
```sh
git apply --include='source files/public/realms/*'   'on-going work/006-living-shorelines/living-shorelines-source.patch'
node 'on-going work/011-contextual-taps/build-011.mjs'   'source files/public/realms' /tmp/new-age-contextual-taps
```
Run `test-contextual-taps.mjs <CDP endpoint> <preview URL> <absolute path
to sim.mjs>` in a fresh Chromium profile. It uses emulated touch and
disposable solo data; it does not replace the need for real-device testing.
