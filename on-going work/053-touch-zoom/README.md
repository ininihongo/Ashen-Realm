# Preview 053: Touch Zoom

Pinch inward on the game map to zoom out; spread two fingers apart to zoom in. The gesture works in Classic 2D and Orthographic 3D using the existing camera range and player follow. It does not change page zoom, player facing, movement speed, multiplayer state or saves. Small movement is ignored. Once a pinch takes over, both contacts are consumed until released. One-finger dragging and directional double-tap still work; the moving joystick can still be used with a second-finger tap.

## Playtest

1. Reopen the browser game online or restart the existing multiplayer host to update automatically. Load a realm on a touch device.
2. Spread two fingers over the map, then pinch inward. Test both directions in Classic 2D and Orthographic 3D. The page should not zoom or scroll.
3. Lift one finger first and drag the remaining finger. Check that it does not start walking, strike, or interact. Lift it, then verify that a new one-finger drag walks and a double tap attacks normally.
4. Hold a moving joystick with one finger and tap with the other to confirm that the interaction still works. Open a menu and verify it still scrolls normally.

Stable files and the existing launcher are unchanged.
