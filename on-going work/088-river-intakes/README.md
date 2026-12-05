# Preview 088: River Intake Flow

Collecting a bucket wakes a small, connected reach of river immediately, without waiting for the river's staggered update queue. Higher neighboring water surfaces share existing water, which also helps fill depressions left by earlier draws. Dams, dry reaches, and isolated ponds still behave normally. Every bucket removes one water packet from the world.

Test in an existing or new realm:
1. Staff a Gatherer near a river. Watch the tile as the worker collects a bucket; if the neighboring surface is higher and the path is open, it should start filling right away.
2. Scoop from the river yourself, then from an isolated puddle. The puddle should still eventually run dry.
3. Restart the existing multiplayer host to pick up the signed update. The browser should say Preview 088, and both players should see the same water level.

The GitHub Pages files and portable host updater carry the same fix. No new launcher or save migration.
