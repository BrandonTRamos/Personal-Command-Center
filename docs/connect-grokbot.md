# Connect Grok Bot to Command Center

Setup and troubleshooting notes from November 8, 2026. Use the normal Grok Bot MCP connection; no OAuth changes or bridge are needed for this setup.

## The setup that worked

1. Update the Grok Bot desktop app to **0.79.2 or later**.
2. In Command Center, open **Settings → Agent keys**. Copy the production MCP URL and create a key named `Grokbot`. Choose the tool permissions it needs; all four permissions expose all four tools.
3. In Grok Bot, open **Connect Apps**, scroll to the bottom, and choose **Add a custom connector**.
4. Configure the connection using the values below. Enter the key privately in the connector form, never in chat or model-visible tool arguments.
5. Save the connection, then verify it with the read-only check below.

| Setting | Value |
| --- | --- |
| Name | `Command-Center` (a label of your choice) |
| Production URL | `https://w4esbpn5m6ohrgnsob7spwfdby0gtiph.lambda-url.us-east-1.on.aws/` |
| Transport | HTTP / Streamable HTTP |
| Header name | `Authorization` |
| Header value | `Bearer <agent key>` — include one space after `Bearer` |
| Client ID | Leave blank |
| Client Secret | Leave blank |

Client ID and Client Secret are OAuth settings. This setup uses a bearer API key. The key is shown only once when created; if you no longer have it, create a replacement. Do not use the repository's `amplify_outputs.json` URL: that file points at the sandbox. Settings in the production app is the source of truth if the production URL changes.

Cursor staff confirmed the custom-connector form in [Grok Bot 0.79.2](https://forum.cursor.com/t/grok-bot-secure-field-for-a-custom-mcp-api-key/177508). Exact field labels may vary by version.

## Verify the connection

The successful setup screen showed **Connected**, transport **HTTP**, and **4 of 4 enabled** tools:

- `add_summary`
- `add_task`
- `get_today`
- `publish_briefing`

Ask Grok Bot:

```text
Using the existing Command Center MCP connection, list its available tools,
then call get_today with empty object arguments. Report whether it succeeds.
Do not change tasks, publish anything, or show credentials.
```

Fewer tools are expected if the key has fewer permissions. Connected status and discovered tools alone do not prove a tool call works.

During troubleshooting, a separate direct production test with a temporary read-only key passed initialization, tool discovery, and `get_today` (HTTP 200 in approximately 1.4 seconds). That temporary key was deleted. The conversation did not record a successful Grok Bot `get_today` call after the manual setup; run the check above to confirm it.

## Brief items that need no action

Tell each agent that adds to the brief when to use `kind: "update"` in `add_summary`: only for information that needs nothing from the user, such as "Spending is on pace for the week." Updates fold into one row under the items that need attention. Leave `kind` out when there is anything to do, decide or check, or when unsure. Agents that never send it keep working as before. If the agent doesn't offer `kind`, reconnect or refresh its tool list. Suggested wording is in [connect-grokbot.txt](connect-grokbot.txt) under "Suggested instructions".

## What went wrong during rotation and reset

The original connection used a local `stdio` process. After key rotation, `get_today` returned `MCP error -32001: Request timed out`. No HTTP response or original process configuration was captured, so the cause of that timeout was **not established**.

The replacement connection was installed using only its name and URL. It had **no Authorization header**, discovered zero tools, and reported `failed_to_load`. Missing authentication explains that replacement's failure.

Saving a key through Grok Bot's general secure-secret card did not establish that the MCP connector was using it. The agent's `AddMcpServer` controls accepted literal headers/environment values but exposed no documented binding to that saved secret. Instructions to load a saved secret, substitute an environment placeholder, or install a bridge did not resolve that limitation. The recovery path was entering the key directly in the owner's custom-connector form.

The app still uses the same URL, bearer-header format, tool names, and stateless JSON MCP transport. Hardening added scopes, expiry, quotas, request limits, and stricter validation; see [security notes](security.md). It did not add OAuth.

## Key expiry and future rotation

New keys expire after **90 days**. This is an application policy, not an MCP requirement. Settings shows expiry and permissions. Configurable expiry has been discussed but **has not been implemented**.

1. Create a replacement key before the current one expires.
2. Configure Grok Bot to use it through the private connector form.
3. Verify `get_today` through Grok Bot.
4. Revoke the previous key only after that check succeeds.

**Editing an existing custom connector's Authorization header has not been verified.** The Connected screen shown during setup had no visible credential-edit control. Do not promise that the pencil beside the `default` account label edits credentials. If the installed version offers no credential editing, rotation may require recreating the connector through **Add a custom connector**. Do not uninstall a working connection merely to investigate this.

## Troubleshooting signals

| Result | Meaning / next check |
| --- | --- |
| HTTP 401 | Missing, wrong, revoked, expired, or malformed key; check the connector's actual Authorization header. |
| HTTP 429 | Per-key request quota reached; wait for `Retry-After`. |
| HTTP 503 | Authentication/storage temporarily unavailable; investigate the server. |
| `failed_to_load`, zero tools | Connector discovery failed; check authentication and capture the underlying HTTP response. |
| MCP `-32001` timeout | No response reached the client in time; this alone does not establish a bad key or a server outage. |

Capture the failing method, HTTP status if available, and measured duration. Keep keys and authorization-header values out of screenshots, chat, logs, and this repository. Use `get_today` for connection checks rather than creating test tasks or brief items.

The older [CLI and tool reference](connect-grokbot.txt) describes provisioning and tool arguments. Its generic client examples are not a substitute for the private Grok Bot connector form.
