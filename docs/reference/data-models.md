# Data models

`defineData` in `amplify/data/resource.ts` is authoritative for AppSync and DynamoDB. Use `node scripts/map.ts amplify/data/resource.ts` for model and operation ranges. UI shapes live in `src/data/types.ts`.

## Task and House maintenance

- `Task` allows one free-form category, `sortOrder` for dragging, reminders by lead minutes or clock time.
- Maintenance uses the same Task IDs and retains completed rows permanently. `maintenanceId` points to the retained root. Occurrences carry area, DIY/Pro, optional `maintenanceTags`, frequency, archive projection and reconciliation error.
- The open row supplies `usualVendorId`, `bookingState` (to_book/booked), `booker` (brandon/agent), `bookingVendorId`, `bookingBy` (agent, unset for app changes) and `bookingAt`. Completed rows supply `serviceBy`, `serviceVendorId`, `serviceCost` and `serviceNotes`. See `house.md` and `house-jobs.md`.

## Summary and Decision

- `Summary` is an agent brief item. Missing `kind` needs action. An update needs none (`today.md`).
- `Decision` contains authenticated source, text, ordered choices (id/label), links, requestKey, optional explicit requestDate for retries, expiresAt and AppSync timestamps. Opaque IDs bind the requesting key to its request key (`mcp.md`).
- Outcome fields are choiceId, answeredAt, dismissedAt and snoozedUntil. Missing or null revision means zero.
- The signed-in app has read-only model access. `respondToDecision` takes ID, creation time and revision. `answer` requires an offered choice ID, `snooze` only a wake timestamp and `dismiss` no choice. Record dismissal time on the server.
- The decision Lambda requires AppSync user pool identity. Its only table grants are GetItem and UpdateItem. `decisionStatus` uses ConsistentRead with ID and creation time after an uncertain response.
- One conditional write checks original creation time, revision, pending state, server deadline and offered choice or wake time strictly between now and expiry.
- Success and conflict both return stored state. Preserve the first outcome and timestamp. Older clients cannot clear a question through Summary.

## Note, NoteFollowUp and Order

- `Note` has optional title, required text, source (unset means Brandon) and taskId (hides converted notes). Research uses research, findings, researchSource and researchedAt (`post_research`). App-only researchSeenAt records the latest opened finding or answer for Today's indicator.
- `NoteFollowUp` rows keep questions separate so concurrent answers and new questions cannot overwrite one another. Answer through `post_research` with `follow_up_id`.
- `Order` requires item. `etaLatest` turns `eta` into a window. See `ORDER_STATUSES` in `src/lib/orders.ts`. Missing source or `statusBy` means Brandon. `statusAt` timestamps changes. Agent changes set statusBy for push. App changes clear it.

## House HomeFact and Vendor

- `HomeFact` requires label, value and area, reusing area spelling ignoring case. `Vendor` requires a unique name ignoring case. Missing source means Brandon for both.
- See `house.md` for Home profile and `save_vendor`. Notify reads Vendor IDs and names for booking pushes through its schema-wide grant.

## NetWorthAccount, NetWorthBalance and NetWorthSettings

- `NetWorthAccount` needs a name unique among open Accounts ignoring case and a kind (retirement, investments, cash, property or debt). Optional heldAt and updateEvery (1, 3, 6 or 12 months, default 1 or 6 for Property). `closedOn` (YYYY-MM-DD) applies from that day (`isClosed`).
- Only the app edits Accounts. See `net-worth.md` for `record_balance` and `get_net_worth` access.
- `NetWorthBalance` holds accountId, date (YYYY-MM-DD), dollars (positive owed for Debt) and source (agent, “Fidelity file” or unset for Brandon). `balanceId` uses account ID and date for one row per day.
- `NetWorthSettings` uses `id = "default"`. `startDate` bounds chart, change line and MCP history. Earlier Balances still carry forward. Accept today or earlier. No row uses `DEFAULT_NET_WORTH_START_DATE` (2026-11-27). Explicit null starts at first Balance (`src/lib/netWorthSettings.ts`).

## FidelityLink and NetWorthHoldings

- `FidelityLink` ID is the full account number. Store accountId, ignored and name refreshed per upload. App only. Agent tools must never read links or return account numbers.
- `NetWorthHoldings` uses `balanceId` and stores accountId, date, total and a list of `NetWorthHolding` entries (name, symbol, quantity, price, value, costBasis, with null for missing values).
- One per Account per upload day. Count only while a matching Balance has the file source and same total (`holdingsCount`). Index by accountId and date (`listNetWorthHoldingsByAccount`).

## Calendar EventLink and PushDevice

- `EventLink` stores seriesA, seriesB and same. ID joins sorted series keys with `|`.
- `PushDevice` stores endpoint, userAgent and seenAt. Missing `kind` means Web. Web uses subscription URL with p256dh and auth. Apple stores a hex push address without those fields.

## AWS Ec2Instance, AmplifyApp and AwsCost

- Only `aws-monitor` writes these models (`aws.md`).
- `Ec2Instance` uses instance ID and preserves `lastAction` and `lastActionAt` for controls.
- `AmplifyApp` uses app ID and stores `jobs` and `branches` as JSON strings. `AwsCost` has one `current` row.
