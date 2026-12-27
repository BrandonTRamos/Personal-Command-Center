# MCP endpoint

`amplify/functions/mcp/server.ts` owns protocol, tool schemas and dispatch. `handler.ts` wires DynamoDB and the data client. Check admission and key permissions with any tool change. See `docs/house-mcp.md` for House tools.

## Transport, attribution and dates

- External agents call the Lambda Function URL (`custom.mcpUrl` in `amplify_outputs.json`). Stateless Streamable HTTP accepts POST with JSON responses. GET returns 405.
- Agent changes carry the agent name as `source`. Default dates use `APP_TIMEZONE` in `amplify/functions/mcp/resource.ts`.

## Brief items, add_summary and get_today

- `add_summary` accepts up to three `links` ({label, url}). Omit `kind` for action needed. Only `kind: "update"` means no action. `summaryKind` rejects null, empty, unknown values and updates combined with `decision`.
- `get_today` returns today's brief, open overdue or due-today tasks with category, due time and reminder, `waiting` with who, since and follow-up day, and `taskCategories` across all tasks.
- Prevent re-adding work. Return checked items in `completedSummaries` with `movedToTask` where applicable and snoozed items with `snoozedUntil`. Include `kind` on `summaries` and `completedSummaries` when set. See Agent questions below for decisions.

## Notes, add_note and research

- `add_note` accepts `text` up to 5000 characters and optional `title` up to 200 (`checkNote` in `src/lib/notes.ts`).
- `get_research_requests` returns `notes` awaiting findings (id, title, text, addedBy, createdAt) and unanswered `followUps` (id, noteId, question, askedAt, parent title, text, findings, findingsBy and `earlier` answered questions).
- `post_research` takes `note_id` and plain-text `findings` up to 20000 characters. With `follow_up_id` it answers that question and preserves the original findings. Existing permissions work.

## Orders, get_orders, add_order and update_order

- `get_orders` returns outstanding orders soonest first with `late` and `statusUpdatedBy`. `include_done` adds the 50 most recent completed ones.
- `add_order` requires `item`. `duplicateOrder` checks store, item and order number. See `ORDER_PROPERTIES` in `server.ts`.
- `update_order` takes `order_id` plus changed fields. Empty string or null clears an optional field. Preserve omitted fields. Status changes stamp `statusAt` and `statusBy` and trigger push.

## Tasks and add_task

- `add_task` in `server.ts` requires `due_time` (HH:MM) for either reminder. `follow_up` requires `waiting_on`.
- Accept legacy `description` for `notes`, preserve established category spelling and support English or RRULE repeats based on due or done.

## Briefings and publish_briefing

- `publish_briefing` accepts `html` up to 350 KB and requires a `category` from `BRIEFING_CATEGORIES` in `src/lib/briefings.ts`.
- Default `title` to the page's `<title>`. Reusing a `key` for the same agent replaces the briefing.

## House tools and permissions

- `amplify/functions/mcp/house.ts` handles `get_house`, `add_house`, `update_house`, `house_action`, `postpone_house`, `record_house_service` and `book_house`. Only mark To book after Brandon agrees.
- `amplify/functions/mcp/homeProfile.ts` handles `get_home_profile`, `save_home_fact` and `save_vendor`. Each tool needs its own scope. Check `docs/house-mcp.md` for fields and partial writes.

## Net worth writes with record_balance

- `record_balance` in `amplify/functions/mcp/netWorth.ts` has its own opt-in scope. Without arguments return open Accounts (id, name, kind, heldAt, `lastUpdated` or null, `outOfDate`). Never return amounts.
- Supply `account` (ID or exact name ignoring case), `amount`, optional `date` (default today) and optional `confirm`. `recordBalance` sets agent `source`. Return `recorded`, `replaced` and the list. Never add, rename, close or delete Accounts.
- `NetWorthError` covers unknown arguments, invalid amounts or dates and swings requiring `confirm: true`. Unknown Accounts and Closed Accounts on or after closing return open names. Earlier dates remain writable by ID or name.
- Replacing a “Fidelity file” Balance invalidates same-day Holdings. Delete afterwards (`dropsHoldings` and store `deleteHoldings`). Only log cleanup failure because invalid records no longer count.

## Net worth reads with get_net_worth and Holdings

- `get_net_worth` is read-only with separate opt-in. `getNetWorthTool` in `mcp/netWorth.ts` uses `netWorthOn` for today and `netWorthHistory` for month ends.
- Return `asOf`, `startDate` (`NetWorthSettings` row “default”, missing defaults to 2026-11-27, null means cleared), `netWorth`, `assets`, `debts` and `byKind` totals for open Kinds in `KINDS` order.
- `accounts` sorts open Accounts by Kind then name. Include id, name, kind, heldAt, `balance` and `date` from `balanceOn` today (null when missing), `recordedBy` (agent, “Fidelity file” or “user”) and `outOfDate` via `freshness`.
- `closedAccounts` uses the Closed order and only id, name, kind, heldAt and closedOn.
- `history` returns date and netWorth oldest first for the last `months` month ends through today. `historyStart` is the later of first Balance and startDate. Carry forward earlier Balances.
- Accept integer months 1–120, default 24 (`MONTHS_DEFAULT` and `MONTHS_MAX`). Reject unknown arguments.
- `holdings` is strictly boolean, default false. Only true reads `NetWorthStore.holdings()` (`NetWorthHoldings`). Same scope. Never expose Fidelity numbers or links.
- Each open Account then gets its newest qualifying set (`newestHoldings`) or null. Include date and items by descending value (`byValue` in `holdings.ts`). Each item has name, symbol, quantity, price, value and costBasis with null for missing fields. These are dated values. Closed Accounts have none.

## Agent questions, decision ownership and get_today

- `add_summary` with `decision` requires both `add_summary` and `get_today` on one key (`amplify/functions/mcp/decisions.ts`). The question appears immediately regardless of optional summary date.
- Accept 500 characters, up to three ordered links, request_key, two to four ordered choices and expires_at (zoned ISO timestamp within seven days). Labels must differ after case and whitespace normalization. Schema, validator and atomic choice check share `amplify/functions/decision/limits.ts`.
- Authentication derives a private owner secret from the issuing key. HMAC over the request key yields the stable ID. The display name grants no authority. The app receives no reusable owner ID or credential.
- AppSync inserts only if absent. On conflict or past deadline `postDecision` compares normalized explicit date, text, ordered links, choices and deadline. Retry missing reads with bounded backoff. Identical retries reuse the retained ID. Changed requests need a new request key.
- `get_today.decisions` checks IDs against caller and request key. Return open questions and outcomes younger than seven days by server time, newest activity first. Reads preserve results.
- `decisionState` prioritizes earlier answers and dismissals over expiry. Expiry dates from the deadline. Return `snoozedUntil` only while active, then resume pending until resolved or expired.
- Only answers carry the original choice and label. Explicit Skip is an answer. Dismissal returns `dismissed` without choice or answer time.
- Agents cannot answer, dismiss or snooze. Neither silence nor dismissal implies consent. No choice triggers an action. Agents track processed IDs, check the original deadline and confirm availability before acting.

## Admission, limits and agent key permissions

- Public Function URL, reserved concurrency 5 (`amplify/backend.ts`). Excess requests get 429.
- `mcp/access.ts` and `agent-keys/policy.ts` enforce consistent reads, atomic 60 requests per key per minute, 512 KiB requests, 10 messages per batch and two simultaneous tools. Auth or storage failures run nothing. Quota responses include `Retry-After`.
- New keys last 90 days. Choose from `TOOL_SCOPES` at issuance. Existing keys retain their original grants when new tools are added. `keyPolicy` rejects missing or malformed permissions or expiry, revoked keys and expired keys.
- `OPT_IN_SCOPES` contains `record_balance` and `get_net_worth`. Keep them unticked in Settings and out of `DEFAULT_SCOPES` for implicit lists, terminal defaults, `useAgentKeys` fallback and demo keys.

## Authentication, key storage and revocation

- One `Authorization: Bearer <key>` per agent. Only the SHA-256 hash is stored in a separate DynamoDB table in `amplify/backend.ts`, outside the app data schema. Update `lastUsedAt` at most hourly.
- Settings > Agent keys resolves `/mcp` against `mcpUrl` from `src/lib/backend.ts` for display and Copy. Show permissions and expiry. New keys appear once.
- `amplify/functions/agent-keys` implements `createAgentKey`, `listAgentKeys`, `revokeAgentKey` and `deleteRevokedAgentKeys`. See `keys.ts` for format and names. The terminal alternative is `scripts/new-agent-key.sh <agent>`.
- Confirm Delete revoked keys. Require `revokedAt` on each delete so active keys remain. Missing records always fail authentication.
