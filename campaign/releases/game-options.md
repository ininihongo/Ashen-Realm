# Game options

**Realm → Game options** opens the rule editor. You can also find it in **Developer options**. In the lobby it sets defaults for your next new realm; once inside a realm it changes that world's own rules. In multiplayer only the host edits them, even when a guest has other developer powers. Guests can view the rules.

Use the search field or expand the categories. Each field shows its default and has enforced bounds. An invalid value rejects the entire save instead of applying half of it. **Restore defaults** affects the rule settings, not your inventory, buildings, discoveries or quests.

The editor covers the local calendar, food and water, movement, combat and healing, fog and exploration, resource yield and regrowth, construction and leveling, crafting and ammunition, trade, population, diplomacy, wars, raids, tides and other natural hazards. Costs and meters reflect the current settings. Some rules affect future work or spawns, not things already built or queued. To choose a custom starting setup, set options before creating the realm.

This is a supported world-rules editor, not direct access to every engine constant, recipe component, generated terrain tile or save variable. Invite permissions, display and Hub updates still have their separate controls.

## Verify after updating
- Open **Realm → Game options**. Search for movement and raise player movement to 1.5. Save and walk. Reopen to see the value persist.
- Change day length, then check that the clock continues from the displayed time instead of jumping. Try flattening a build pad and comparing a crafting price after changing either rule.
- Join from another browser. The guest should see the host’s current rules but not be able to edit them, even with developer powers.
- Use **Restore defaults**. Check that the rules reset and the realm’s progress remains intact.

This patch includes the [15-minute default day and opt-in Ashen Hub](slow-time-and-ashen-hub.md). Install by closing the host and unpacking the patch over **Windows Portable – Frontier Update**, keeping your runtime, `local-data` and `host.env`.
