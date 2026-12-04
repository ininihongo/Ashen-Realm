# Preview 017: multiplayer movement and guest presence

Preview 016 joined HTTPS guests correctly, but the browser serialized the
guest's absent owner key as a null field. The guest-only HTTPS gateway
correctly rejected that field. The host stopped receiving heartbeats and
eventually hid the guest; the guest retained the initial host snapshot.

Preview 017 binds each transport to a single identity: a room for a guest,
or an owner key for the host. Status polls, motion, aim and actions all use
that same identity. The public gateway's access controls are unchanged.

Use the update ZIP on an existing Windows Host Preview 016 or apply
host-016-to-017.patch to its extracted files. The patch does not touch
host-data, the HTTPS certificate, invites or port settings. See
PLAYTEST.txt for a two-player check. Standalone GitHub Pages solo is unchanged.

Run test-guest-routing.mjs from the patched game directory with Node 24
to check the actual browser transport's request bodies.
