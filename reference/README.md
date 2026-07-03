# Reference Implementation

Working, deployable-shape files behind this guide, cleaned of client-specific
naming. The prose guides (`../01`–`../04`) explain *why*; these files show
*exactly what was built*, so you can copy-adapt rather than write from scratch.

Every `<PLACEHOLDER>` here follows the legend in `../00-overview.md`.

## Salesforce (`salesforce/`)

| File | What it is | Deploy path |
|---|---|---|
| `agent-script.agent` | The Agent Script source | `force-app/main/default/aiAuthoringBundles/<AGENT_API_NAME>/<AGENT_API_NAME>.agent` |
| `GetMyOpenCases.cls` + `.cls-meta.xml` | Invocable Apex identity resolver | `force-app/main/default/classes/` |
| `messaging-channel.messagingChannel-meta.xml` | MessagingChannel with `authMode: Auth` | `force-app/main/default/messagingChannels/<MESSAGING_CHANNEL_API_NAME>.messagingChannel-meta.xml` |
| `embedded-service-config.EmbeddedServiceConfig-meta.xml` | EmbeddedServiceConfig bound to the channel above | `force-app/main/default/EmbeddedServiceConfig/<EMBEDDED_DEPLOYMENT_API_NAME>.EmbeddedServiceConfig-meta.xml` |

**Not included, and why:** the `Bot`/`BotVersion`/`GenAiPlannerBundle` metadata
and the agent's permission set are *generated artifacts* — Salesforce writes
them when you run `sf agent publish authoring-bundle`. Hand-copying them adds
noise without adding reproducibility; generate them from `agent-script.agent`
instead, per `../01-salesforce-setup.md` step 5.

## External web app (`webpage-demo/`)

| File | What it is |
|---|---|
| `server.js` | Login + JWT-minting + JWKS endpoints |
| `app.js` | Chat widget bootstrap + identity token wiring |
| `index.html` | Minimal login page that loads `app.js` |
| `generate-jwk.mjs` | One-off script: derives `public.jwks.json` from your RSA key pair |
| `package.json` | The only two dependencies needed (`express`, `jsonwebtoken`) |
| `test-agent-api.mjs` | Calls the Agent API directly, bypassing the messaging channel — isolates "is the agent/Apex wiring correct" from "is the channel/auth wiring correct" |

**Not included, and why:** the `keys/` directory (private key, public key, and
the generated `public.jwks.json`) is a runtime artifact you generate yourself
per `../01-salesforce-setup.md` step 1 — never copy or commit real key
material, even the "public" one, since it's tied to a specific deployment.

## How to use these files

1. Pick your own values for every placeholder (agent name, channel name,
   keyset name, org alias, etc.) and keep them consistent across all files.
2. Copy each file to the deploy path shown above, replacing placeholders as
   you go.
3. Follow `../01-salesforce-setup.md` through `../04-test-script.md` in order.
