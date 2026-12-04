# Preview 025: Mobile joystick sync

Restart the same dedicated host and reload each hosted browser. No new ZIP and no save reset. The standalone browser update uses the same joystick logic and keeps the previous save. For an older cached standalone tab, close all game tabs and reopen the public browser URL online.

In Preview 024, a small touchscreen drag at higher Orthographic 3D zoom could send a direction so small the host rejected it. The game retried the exact same packet ahead of every subsequent movement. Changing views could not clear that packet. Classic 2D sent larger directions and did not normally trigger this.

The joystick now sends the same valid direction across all zoom levels and uses drag strength for speed, as in solo play. Releasing sends a stop. The host still validates actions and movement time; if a specific packet is permanently rejected, later movement is no longer stuck behind it. Network timeouts continue to retry normally.

## Test
1. On a phone or touch device, select Orthographic 3D and zoom in.
2. Drag the joystick slightly right on clear ground for a second, then release. The player should move a short distance and stay there.
3. Use a longer drag, then switch to Classic 2D and back without refreshing. The player should move steadily in both.

Source patch applies to Preview 024. Run test-mobile-motion.mjs in the host app root. Confirmed the original failure and fixed behavior using actual touch events on a 390px Chromium viewport against the dedicated host.
