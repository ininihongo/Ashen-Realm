# Ashen Realms: Local Conversations

This edition is a standalone, single-player browser game. No login, model, network connection, API key, or radio subscription is required. The same terrain, building, combat, simulation, and save code runs in the browser. The existing hosted world is not migrated or overwritten.

## Start on Windows

1. Extract **Ashen Realms - Local Edition.zip** to a folder.
2. Double-click **Ashen Realms.html**. If Windows asks what to use, choose Chrome or Edge.
3. Choose **Start local realm**. Use **Continue saved realm** next time. Keep using the same extracted file path and browser profile; moving it or clearing browser site data can hide the save. The cloud edition's saves do not automatically transfer.

## Playtest

- **Conversation and quests:** Choose **Quests** to see travellers’ leads. Walk to a settlement, select a nearby resident and press **E**. Choose **Do you have a quest?**, then **Accept quest**. Verify the quest appears in the journal. No message needs to be typed.
- **Workers:** Raise a flag, build housing and suitable workplaces, and stock the storehouse with food and water. Talk to a settled resident and choose **I have a job for you**. Try a forester at a lumberyard or a planter with seeds in the storehouse. Watch them walk to work.
- **Crafting:** Open a smithy door and walk in. Speak to the working blacksmith and choose **Craft me something**, or open **Use room**. Pick **Weapons**, **Armor**, or **Tools**, then an item and how to pay. Forging yourself uses materials immediately. A staffed commission progresses in-game; reclaim personal commissions at the forge.
- **Trade:** Use a foreign market counter to buy or sell a preset quantity. At a player-owned market with an assigned merchant, set a buy/sell order using the quantity buttons and finalize it. The cart still travels and handles cargo normally.
- **Diplomacy:** Select a foreign banner to ask about the town, find trade, offer food once per in-game day, or propose an alliance. Allied towns can send messengers; use buttons to accept, decline, or ask for better terms. Negotiation sends a response back, not an automatic quest or guaranteed counteroffer.
- **Preservation:** Close the tab, then reopen the same file in the same browser. Verify **Continue saved realm** loads the local save.

## Build and test

Run `npm run build:local`. The output is `dist/local/Ashen Realms.html`; it embeds the CSS, script modules, and all procedural world assets. The page blocks outbound connections. The standalone build does not deploy or modify the hosted Site. For both editions' regression tests, run `npm test`.
