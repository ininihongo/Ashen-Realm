# Ashen Realms · Radio Wake

The game now exposes the private Ashen Realms plugin event `realm.radio.requested`. A verified MCP Events subscription sends a signed wake when a new manual radio question or permitted developer request is saved. Use `ashen_radio_request` from the same signed-in owner account to read and answer that specific request without a DM code. Only the request and realm identifiers and category appear in the wake packet.

## Connect and test

1. In your cloud realm, set **Realm → Manual**. Under **Players & developer options**, enable **Dot wake access** and copy the realm identifier shown there. Do not share the separate private DM code. If an older realm is not yet linked, link it to your signed-in account first.
2. In your Dot or a Work Cloud chat, make sure the site's **Ember & Tide** plugin is connected and lists **Realm radio requested**. Ask to subscribe to that event for the realm identifier. Authorize only in-game replies or the supported event actions from the realm's verified queues. If the event isn't listed, rescan the plugin first.
3. Send a new, harmless in-game question. Verify the Dot wakes without a follow-up chat and the reply appears in the game. Older pending questions aren't replayed by the webhook. They remain available in the existing manual radio.
4. Disable access from the realm to stop delivery and delegated actions immediately, or tell ChatGPT to unsubscribe. No changes to the project's AI or its billing are needed.

The game's restart-safe subscriptions expire after up to one day and can be refreshed. Cross-account writes, duplicate resolutions, unverified callback URLs and non-Manual mode are denied. Transient delivery failures get bounded retries with the same event ID. An MCP Events subscription is still required before live delivery can work, and workspace plugin/event controls apply. See [OpenAI's MCP Events instructions](https://developers.openai.com/plugins/build/mcp-events) for platform testing and rescanning.

This release does not add on-demand tsunamis or reinterpret them as earthquakes.

## Subscription compatibility update

The MCP 2.0 discovery reply now includes its completion marker. Signed callbacks work with regional ChatGPT/OpenAI callback hosts, without following redirects or allowing untrusted destinations. The read-only `ashen_radio_queue` check distinguishes a missing sign-in, unavailable realm, disabled access, or Manual-mode requirement without revealing another realm's records. The game logs only fixed subscription status categories, never codes, callback URLs or request text.
