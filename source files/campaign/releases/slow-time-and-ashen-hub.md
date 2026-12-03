# Slow Time and Public Ashen Hub

Local and portable realms now use a **15-real-minute day**, five times the former day length. The patch keeps an existing save's displayed date and time at the moment of upgrade. Nights, survival drain, and tides follow the slower calendar. Town decisions have more breathing room; walking, combat, stamina recovery and ordinary crafting do not run at one-fifth speed. This does not change the older hosted cloud Site.

## Turn on Hub updates
1. Close the Windows host. Extract the patch into the existing **Windows Portable** game folder and replace the updated files. Keep `local-data`, `host.env`, and the bundled runtime. No new world or Node.js install needed.
2. Open the game through the local host launcher. In the realm, open **Realm → Players, invites and developer options → Public Ashen Hub**. In browser-solo mode served by the local host, choose **Realm → Developer options**. The static offline HTML remains offline.
3. Choose **Enable Ashen Hub updates**. It checks once immediately and about every three minutes while the host is playing. **Pull updated quests now** checks manually. Sync is off until enabled, per realm. The host's setting applies to guests.
4. Talk to a town leader or settled resident. Choose **Do you have a quest?**, then **Discuss quest** under **Ashen Hub requests** and accept the pinned offer. Start with supplies, scouting or a hunt.

The initial Roadwardens pack has eight quests. Public GitHub content is read-only on player machines. It requires no GitHub login for pulls and never uploads player data. Existing optional private-save backups are separate. Failed or invalid downloads leave the last working pack intact. Turning off Hub sync stops new imports and new Hub offers without deleting quests already offered or accepted. Ordinary realm updates still arrive through normal game patches, not by executing downloaded code.

## Playtest
- Compare the **DAY** display before closing and immediately after upgrading a saved realm. The clock shouldn't jump. Walk and swing a weapon to check controls.
- With Hub off, verify it does not automatically import. Enable it and check the catalog name and total in Developer options. Complete the stone delivery, or take a scouting quest and return to the giver.
- Turn Hub off after accepting a quest. Confirm that you can still finish it and the game doesn't add new requests from the pack.
