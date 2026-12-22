# Data models

`defineData` (AppSync + DynamoDB), in `amplify/data/resource.ts`.

- `Task`: see the schema above for fields.
  Reminders use minutes before or a clock time.
  Each task has at most one free-form category.
  Dragging sets `sortOrder`.
  - Maintenance occurrences also have `maintenanceId` (retained root ID), area, DIY/Pro designation, optional custom tags (`maintenanceTags`, a list of strings), source frequency, archive projection, reconciliation error, `usualVendorId` (the Job's usual Vendor, on its open occurrence),
    - booking on its open occurrence (`bookingState` to_book/booked, `booker` brandon/agent, `bookingVendorId`, `bookingBy` the agent that last changed it (unset = Brandon in the app), `bookingAt`; see Booking in `house.md`) and Service details on completed ones (`serviceBy`, `serviceVendorId`, `serviceCost`, `serviceNotes`; see `house.md`).
    - House uses the same Task IDs as Today and Tasks; its completions are retained permanently.
- `Summary`: agent-written items in Your brief (fields in the schema above).
  - `kind` is empty (the item needs Brandon) or `update` (it needs nothing from him; see `today.md`).
- `Decision`: an agent question in Your brief.
  - The signed-in app can only read the model.
  - It stores the authenticated source, text, links, ordered choices (id and label), requestKey, optional requestDate (the explicit date for retry comparison), expiresAt and AppSync timestamps.
  - Its opaque ID binds the issuing key to the request key (see `mcp.md`).
  - The optional outcome fields are choiceId, answeredAt, dismissedAt, snoozedUntil and revision (missing or null means zero).
  - The signed-in app sends the ID, creation time and revision through `respondToDecision`.
  - Action `answer` requires an offered choice ID.
  - Action `snooze` takes only a `snoozedUntil` timestamp as its payload.
  - Action `dismiss` accepts no choice and records only a server dismissal time as the outcome.
  - The decision Lambda requires the AppSync user pool identity and has only UpdateItem and GetItem on this table.
  - The signed-in decisionStatus query uses the same Lambda to read a matching ID and creation time with ConsistentRead after an uncertain response.
  - One conditional write checks the original creation time, revision, pending state, deadline against server time and any offered ID or wake time (strictly between server time and expiry).
  - Both a successful write and a conflict return the stored state, preserving the first outcome and timestamp.
  - Older app versions cannot clear one through Summary.
- `Note`: optional title, text (required), source (the agent; unset = Brandon), taskId (set once made into a task, which hides it), research (the Research switch), findings, researchSource and researchedAt (posted by an agent with `post_research`), researchSeenAt (the newest findings/answer time when Brandon last opened the note; app-only, drives Today's research pill)
- `NoteFollowUp` stores a question about a note's findings.
  An agent fills in the answer fields via `post_research` with `follow_up_id`.
  - Rows of their own, not a list on the Note, so a new question and an agent's answer can't overwrite each other
- An `Order` requires an item.
  See `ORDER_STATUSES` in `src/lib/orders.ts` for outstanding vs done.
  `etaLatest` turns `eta` into a window.
  Missing source or `statusBy` means Brandon.
  `statusAt` dates the last change.
  Agent changes set `statusBy` and trigger a push.
  App changes clear `statusBy`.
- `HomeFact`: label (required), value (required), area (required; a Job area, spelled like an existing one when only the case differs), source (the agent; unset = Brandon).
  - House's Home profile (see `house.md`)
- A `Vendor` needs a unique name ignoring case.
  Missing source means Brandon.
  - See `house.md` for the Vendor list.
    Agents use `save_vendor` to add, edit and remove Vendors.
    The notify function uses its schema-wide grant to read IDs and names for booking pushes.
- `NetWorthAccount`: name (required, unique among open Accounts ignoring case), kind (required: retirement, investments, cash, property or debt), heldAt (where it's held), updateEvery (update rhythm in months: 1, 3, 6 or 12; unset = 1, or 6 for Property), closedOn (the day it was Closed, `YYYY-MM-DD`; unset while open; `isClosed`).
  - The Net worth page's Accounts (see `net-worth.md`); added and edited in the app only (agents only record Balances, `record_balance`, and read the figures, `get_net_worth`)
- `NetWorthBalance`: accountId, date (`YYYY-MM-DD`), amount (dollars, a Debt's as the positive amount owed), source (the agent, "Fidelity file" for one read from Fidelity's positions file; unset = Brandon).
  - Id `<account id>:<date>` (`balanceId`), so there is one per Account per day
- `FidelityLink`: id = a Fidelity account number (in full), accountId (the Account it goes to), ignored (issue 02), name (Fidelity's name, refreshed each upload).
  - Written in the app only (Import from Fidelity); never read by an agent tool
- `NetWorthHoldings`: id = that day's Balance's (`balanceId`), accountId, date, total (what they add up to), holdings (a list of `NetWorthHolding`: name, symbol, quantity, price, value, costBasis; missing ones null).
  - One per Account per Fidelity upload day; counts only while its Balance is the file's for that total (`holdingsCount`).
  - Secondary index on accountId + date (`listNetWorthHoldingsByAccount`).
  - No Fidelity account number
- `NetWorthSettings`: single row (`id = "default"`), `startDate` (`YYYY-MM-DD`, today or earlier).
  - Earliest day shown in the Net worth chart, change line and MCP `get_net_worth` history (earlier Balances still carry forward).
  - No row yet = `DEFAULT_NET_WORTH_START_DATE` (`2026-11-27`); null on an existing row = cleared (start from the first Balance).
  - Rules: `src/lib/netWorthSettings.ts`
- `EventLink`: a remembered merge choice for two event series (id = the two series keys sorted and joined by `|`; `seriesA`, `seriesB`, `same`)
- `PushDevice`: `kind` (`'web'` or `'apple'`, optional: the Web app saves its browser devices without one, which means `'web'`), `endpoint` (required: web push subscription URL for `'web'`, Apple push address hex for `'apple'`), optional `p256dh` and `auth` (set on `'web'` rows, omitted on `'apple'`), `userAgent`, `seenAt`
- Only `aws-monitor` writes the AWS page’s data (see `aws.md`).
  `Ec2Instance` uses the instance ID and records `lastAction`/`lastActionAt` from app controls.
  `AmplifyApp` uses the app ID and stores `jobs` and `branches` as JSON strings.
  `AwsCost` has one row, `current`.
