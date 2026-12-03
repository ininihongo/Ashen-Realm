# Ashen Realms radio

The [public campaign repository](https://github.com/ininihongo/Ashen-Realm) stores reusable campaign hooks, job definitions, and release notes. It does not store personal chats, save data, access codes, uploaded images, or live realm transcripts. The private in-game journal is the source of truth for a player's evolving campaign. The running game reads only the validated, versioned public catalog, not arbitrary remote files or executable instructions.

## Try it without an account

Start a realm and select **Realm → Game rules**. A resident can reply automatically, explain their work, recognize an existing job request in a player settlement, or record an unambiguous messenger answer. No model, login, or payment is needed. Choose **Manual** to use the private radio code in a separate Daedalus chat instead.

## Opt-in model pilot (hosting owner only)

The [Responses API](https://developers.openai.com/api/docs/quickstart) is not a personal ChatGPT account and has separate billing. Make a project dedicated to the game with a limited API credential, and add billing only if you intend to pay for the pilot. Use the hosting service's secret configuration, not a web form in the game, a public issue, chat, or Git.

1. In hosting, set the private secret `ASHEN_OPENAI_API_KEY`. A revocable project key belongs only on the server.
2. After verifying billing and limits, set `ASHEN_MODEL_ENABLED` to `yes`. An optional `ASHEN_OPENAI_MODEL` overrides `gpt-5.4-mini`.
3. In an owner-only test realm, select **Realm → Enable project AI**, review the consent text, and send a message on the radio. Check that a reply arrives while normal movement remains independent. Unset the enable switch to disable paid calls.

The server saves the question first and schedules the response separately. It validates structured suggestions against the actual conversation, never passes credentials, GitHub writes, or arbitrary game tools to the model, and limits consumption to 20 attempts per realm and 120 globally per UTC day. Requests have short timeouts and bounded context. If the provider is unavailable, exceeds a limit, or returns an invalid response, game rules reply instead. The adapter was verified with mocked Responses API I/O, not a real paid credential in this release.

For public hosting, use a dedicated authorized project or obtain approved [Sign in with ChatGPT plan usage access](https://developers.openai.com/cookbook/articles/sign-in-with-chatgpt) before offering a player-billed experience. Sign-in by itself does not grant model usage, access to someone's ChatGPT history, or permission to call their personal assistant. The public game must not depend on the owner's private ChatGPT account.
