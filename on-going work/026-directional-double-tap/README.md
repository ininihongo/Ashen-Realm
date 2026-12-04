# Preview 026: Directional double tap

On a phone, tap the map twice quickly in roughly the same spot to attack in that direction, even if nothing is selected. Readied spells use the same aimed primary attack. One tap still performs the contextual interaction. While the joystick is held, two taps with a second finger can aim an attack without stopping movement. Placement and the terrain inspector still accept immediate single taps.

Includes Preview 025's Orthographic 3D joystick fix. The movement lane no longer rejects tiny directions based on zoom or gets stuck replaying a failed packet.

Restart the same dedicated host and reload the hosted page. The public browser edition also has the new controls; close existing tabs and reopen online to get its offline update. No new ZIP or save reset.

## Try it
1. In Orthographic 3D, zoom in and drag your joystick a short distance. The hero should move and stay at the new location.
2. Double-tap clear ground to the right, then try another direction once the attack finishes. Each double tap should cause one attack toward that spot, not set a destination.
3. Tap a gatherable resource or door once to interact. Try a double tap with your free finger while walking.

Source patch applies to the Preview 025 host app. Run the included test-double-tap.mjs at the updated app root.
