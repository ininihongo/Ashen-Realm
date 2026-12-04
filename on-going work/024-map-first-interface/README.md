# Preview 024: A map-first interface

![Desktop gameplay and mobile menu from the updated build](ui-preview.jpg)

Restart the same auto-updating dedicated host and reload the game on each device. The public browser edition gets the same interface and updates its offline cache separately. If it reports an update ready, close all game tabs and reopen the usual URL while online. Neither update resets saves.

- No sidebar or persistent help text. The map fills the available window. The square icon switches native fullscreen on and off; browser-window fit is available if fullscreen is blocked.
- One Menu on desktop and touch. Open character, world, session and control screens from it. Contextual actions only appear when relevant. Modal settings and workshops share a readable shell with Back and Close.
- Keep health, mana, stamina, food, water and XP in view. Each SPECIAL move appears in the bottom action bar as soon as its stat reaches rank 4. Click, tap, or use Shift + its stat number (1–7). Recovering moves show seconds remaining and cannot be used again yet.
- The title screen retains Continue and any available host/solo choices. Manual invite entry and solo import/export tools fold away when not in use. The public browser edition still opens multiplayer through a host invite.

## Test

Start or continue a realm and enter fullscreen from the upper right. Resize the window and check the six meters remain visible. Raise Endurance to 4 in Menu → SPECIAL, then activate Second Wind from the action bar; check the cooldown and the health/stamina change. Open Settings → Display and use Back to return. Tap the action bar on mobile. In the public edition, wait for the offline cache to be ready, close the page, and reopen the same URL with the network off.

The signed feed contains the full app. The included source patch applies to the Preview 023 host app. Run test-hud.mjs from the updated game root. The public website changes only its interface and offline manifest, not the underlying standalone gameplay simulation.
