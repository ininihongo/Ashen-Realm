# Live patch relay

The game remains on GitHub Pages. GitHub's release workflow sends the latest signed and fully deployed preview to this Worker once; the Worker broadcasts it over one open Server-Sent Events (SSE) stream per connected tab. Players do not poll GitHub. The current public announcement is retained in a Durable Object and replayed on reconnect for clients that were offline. No save data, player IDs or GitHub credentials pass through the relay.

## Activate once

1. In a Cloudflare account you control, run `npx wrangler login` and then `npx wrangler deploy --config update-relay/wrangler.toml` from the project root. Keep the resulting HTTPS origin (for example, `https://new-age-nights-patch-stream.example.workers.dev`, without `/events`).
2. Generate a random 64-character hexadecimal token, e.g. `openssl rand -hex 32` in a private terminal. Set it as the Worker's secret: `npx wrangler secret put PATCH_RELAY_TOKEN --config update-relay/wrangler.toml`. Also put the same value in the repository's **Settings → Secrets and variables → Actions → Secrets** as `PATCH_RELAY_TOKEN`. Do not put this value in a file, URL, command argument, or chat.
3. Under the same repository **Variables** tab, set `PATCH_RELAY_URL` to the HTTPS origin. Set the same origin as `url` in `docs/patch-stream.json` on `browser-preview`. That URL is public. The browser will use it on the next page load.
4. The next numbered, signed release will send its notes once the exact browser assets, streaming config, and signed updater feed are public. For a currently signed release, a trusted operator can instead run `node update-relay/announce.mjs` in an up-to-date checkout of `browser-preview` with those two values set as private environment variables.

If no relay URL is configured, the game does not attempt a streaming connection and the announcement job is skipped. GitHub Pages cannot host the streaming relay itself. A Cloudflare account, Workers/SQLite Durable Objects availability, and quota review are needed before enabling it (long-lived SSE may incur usage charges on paid plans). The public endpoint returns notes only; browser credentials are neither required nor accepted for publishing. The private `POST /publish` endpoint authenticates a token before parsing content, rejects oversized/malformed bodies, and will not regress the published version. Live streaming draws on a bounded connection pool; tabs losing the stream can reconnect and catch up with its latest retained announcement.

References: [GitHub Pages is static hosting](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages), [Cloudflare Wrangler deployment](https://developers.cloudflare.com/workers/wrangler/commands/#deploy), [Cloudflare secrets](https://developers.cloudflare.com/workers/configuration/secrets/), and [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/).

Run `node --test update-relay/*.test.mjs` to verify authorization, payload limits, idempotency, reconnect and the publish readiness gate without external services.
