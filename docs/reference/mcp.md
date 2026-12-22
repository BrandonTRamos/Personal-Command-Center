# MCP endpoint

- For external agents (they run elsewhere, never in AWS).
- A Lambda (`amplify/functions/mcp`) behind a Function URL, stateless Streamable HTTP with JSON responses only (POST; GET returns 405).
- The URL is in `amplify_outputs.json` as `custom.mcpUrl`.
- Tools:
  - `add_summary` (brief item; optional `links`, up to 3 `{label, url}`; optional `kind: "update"` for an item that needs no action),
    - `summaryKind` in `server.ts` refuses any other `kind`, null and "" included, and `update` together with `decision`. Only leaving `kind` out means the item needs Brandon.
    - `get_today` returns `kind` on `summaries` and `completedSummaries` when it is set.
  - `add_note` (a card on the Notes screen: `text` up to 5000 characters, optional `title` up to 200; rules in `checkNote`, `src/lib/notes.ts`),
  - `get_research_requests` (`notes`: notes Brandon switched Research on for that have no findings yet: id, title, text, addedBy, createdAt; `followUps`: his unanswered follow-up questions: id, noteId, question, askedAt, the note's title/text/findings/findingsBy and `earlier` answered questions)
  - and `post_research` (`note_id`, `findings` plain text up to 20000 characters; shown under the note; with `follow_up_id`, `findings` is the answer to that question instead and the findings stay. No new tool, so existing keys with `post_research` can answer),
  - `get_orders` (outstanding orders soonest first with `late`; `include_done` adds the 50 most recent done ones),
  - `add_order` requires `item` (fields in `ORDER_PROPERTIES`, `amplify/functions/mcp/server.ts`).
    `duplicateOrder` rejects the same store + item (+ order number).
  - `update_order` takes `order_id` and a subset of those fields.
    Only supplied fields change. "" or null clears one except item and status.
    A status change stamps `statusAt` and `statusBy` and pushes it to Brandon.
    `get_orders` shows `statusUpdatedBy`.
  - `add_task` (schema in `server.ts`): either reminder needs `due_time` (HH:MM).
    `notes` accepts the older `description` name.
    Free-form categories reuse existing spelling.
    Repeat accepts English or RRULE, based on due or done.
    `follow_up` requires `waiting_on`.
  - `get_today` (also lists brief items the user checked off, under `completedSummaries` with `movedToTask` when turned into a task, and snoozed ones with `snoozedUntil`, so agents don't re-add them) (today's brief + overdue/due-today open tasks with their category, due time and reminder, waiting tasks under `waiting` with who, since when and follow-up day, plus `taskCategories`: every category in use),
  - `publish_briefing` takes `html` up to 350 KB and requires a `category` from `BRIEFING_CATEGORIES` in `src/lib/briefings.ts`.
    The optional `title` defaults to the page’s `<title>`.
    Reusing an optional `key` with the same agent replaces that briefing.
  - `record_balance` (Net worth, `amplify/functions/mcp/netWorth.ts`: no arguments = records nothing and lists the open Accounts with id, name, kind, heldAt, `lastUpdated` (null = no Balance yet) and `outOfDate`, never an amount;
    - `account` (id, or name exactly ignoring case) + `amount` + optional `date` (default today) + optional `confirm` records a Balance through `recordBalance` with the agent as `source` and returns `recorded`, `replaced` and the list;
    - refuses an unknown Account naming the open ones, and a Closed one (not in the list) for a day on or after its closing day, also naming the open ones, while an earlier day is still recorded by its id or name to fill in its history; a bad amount or date, unknown arguments and a swing that needs `confirm: true`;
    - can't add, rename, close or delete an Account;
    - errors it shows are `NetWorthError`;
    - recording over a "Fidelity file" Balance for the same day then deletes that day's Holdings record (`deleteHoldings` on the store, `dropsHoldings`), whose failure is only logged since the record no longer counts),
  - `get_net_worth` (read-only, its own opt-in permission; `getNetWorthTool` in `mcp/netWorth.ts`, `netWorthOn` for today and `netWorthHistory` for month ends: `asOf`, `startDate` (the configured Net worth history start date from `NetWorthSettings` row `"default"`, defaulting to `2026-11-27` when no row exists, or null when cleared), `netWorth`, `assets`, `debts`, `byKind` (`{ kind, total }` per Kind with open Accounts, in `KINDS` order),
    - `accounts` (open ones by Kind then name: id, name, kind, heldAt, `balance` and `date` from `balanceOn` today, null with none yet, `recordedBy` the agent, "Fidelity file" or "user", `outOfDate` from `freshness`),
    - `closedAccounts` (`closedAccounts` order: id, name, kind, heldAt, closedOn)
    - and `history` (`{ date, netWorth }` at each of the last `months` month ends on or before today, oldest first, none before `historyStart` — the later of the first Balance and `startDate` — while still carrying forward earlier Balances, like the chart);
    - `months` a whole number 1 to 120, default 24 (`MONTHS_DEFAULT`/`MONTHS_MAX`);
    - a non-number, out-of-range value or unknown argument is refused;
    - `holdings` true or false, default false (anything else refused, "holdings must be true or false."): with true each open Account in `accounts` also has `holdings` `{ date, items: [{ name, symbol, quantity, price, value, costBasis }] }` from its newest Holdings record that still counts (`newestHoldings`, so a corrected, typed-over or recorded-over one is left out), items largest value first (`byValue` in `holdings.ts`), missing values (a missing symbol too) null, or null with none;
    - Closed Accounts carry none;
    - Holdings are read (`holdings()` on the MCP `NetWorthStore`, a list of `NetWorthHoldings`) only then;
    - the description says they are as of their day, not live prices;
    - same permission, so existing keys with `get_net_worth` work;
    - no Fidelity account number or link in any result).
  - Items are tagged with the agent's name as `source`.
- Questions (`amplify/functions/mcp/decisions.ts`): `add_summary` with `decision` requires both `add_summary` and `get_today`.
  - The usual text (500 characters) and up to three links accompany a request_key, two to four ordered choices and expires_at (zoned ISO timestamp within the next seven days).
  - The tool schema, validator and atomic choice check share limits in `amplify/functions/decision/limits.ts`.
  - Labels must be distinct ignoring case and collapsed whitespace.
  - The question appears immediately, independent of the optional summary date.
  - After authentication the server derives a private owner secret from the issuing key and uses HMAC over the request key to produce the stable ID.
  - AppSync create conditionally inserts the row only if that ID is absent.
  - On conflict or a past deadline, `postDecision` compares the original normalized request including its explicit date, text, ordered links, choices and deadline.
  - Reads after a conflict or expiry retry a missing row with bounded backoff.
  - An identical retry receives the same ID while retained.
  - A different request needs a fresh key.
  - `get_today.decisions` checks each ID against the caller and request key.
  - It returns open questions and outcomes younger than seven days by server time, newest activity first.
  - `decisionState` gives earlier answers and dismissals precedence over expiry, which dates from the deadline even when observed later.
  - Only answers carry a choice, with its original label.
  - Reads leave results intact.
  - Agents must track processed decision IDs, check the original deadline and confirm availability before acting.
  - Agents cannot answer, dismiss or snooze.
  - Only active snoozes return `snoozedUntil`.
  - At that instant the same question is pending again until it is resolved or expires.
  - An explicit Skip is an answer.
  - Dismissal returns `dismissed` without a choice or answer timestamp.
  - Neither dismissal nor silence implies consent.
  - No choice triggers an action.
  - No reusable owner identifier or credential is sent to the app.
  - The display name carries no authority.
- The Function URL is public, so the function has reserved concurrency 5 (`amplify/backend.ts`); requests beyond that get 429.
- MCP admission (`mcp/access.ts`, `agent-keys/policy.ts`): strongly consistent key reads, atomic 60 requests/key/minute, 512 KiB request limit, 10 messages per batch, two tools at once.
  - New keys last 90 days and carry allowed tools (`TOOL_SCOPES`; a key only gets tools that existed when it was made, so `add_note`, `get_research_requests`, `post_research`, `get_orders`, `add_order`, `update_order`, `postpone_house`, `get_home_profile`, `save_home_fact`, `save_vendor`, `record_house_service`, `book_house`, `record_balance` and `get_net_worth` need a key made after they were added).
  - Opt-in tools (`OPT_IN_SCOPES` in `policy.ts`, now `record_balance` and `get_net_worth`): start unticked in Settings' new-key form and are left out of every "all tools" default (`DEFAULT_SCOPES`: a key made without a list, the terminal script's default, `useAgentKeys`' fallback for a new key and demo keys), so a key holds one only when it's named.
  - Every stored key carries its permissions and expiry (`keyPolicy`); a key with either missing or malformed is refused like a revoked or expired one.
  - Settings shows permissions/expiry.
  - Auth/storage failures run no tools; quota responses include `Retry-After`.
- Auth: `Authorization: Bearer <key>`, one key per agent.
  - Only the SHA-256 hash is stored, in a DynamoDB table defined in `amplify/backend.ts` (not in the data schema, so app users can't read it).
  - Settings > Agent keys shows the MCP URL with a Copy button (`mcpUrl` in `src/lib/backend.ts`, from the outputs; Settings resolves `/mcp` against it for display and copying) and makes, lists and revokes keys,
    - plus a Delete revoked keys button (confirmed) that removes revoked keys' records (each delete conditional on `revokedAt`, so active keys can't go; a deleted key stays refused since MCP rejects keys without a record),
    - backed by the `createAgentKey`/`listAgentKeys`/`revokeAgentKey`/`deleteRevokedAgentKeys` operations and `amplify/functions/agent-keys` (key format and name rules in `keys.ts`).
  - A new key is returned once and shown once (copy it, then Done); only its hash is stored.
  - `scripts/new-agent-key.sh <agent>` still works from a terminal (see its header for production).
  - MCP records `lastUsedAt` at most hourly.
- "Today" for default dates uses `APP_TIMEZONE` (`amplify/functions/mcp/resource.ts`).
- Protocol logic is in `server.ts` with no AWS imports; `handler.ts` wires DynamoDB and the data client.
