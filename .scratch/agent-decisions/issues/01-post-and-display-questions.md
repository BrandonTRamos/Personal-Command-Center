# 01: Post and display questions

**What to build:** An agent can ask a time-limited question in Your brief. Brandon can see who asked, compare the choices and open supporting links on the Web app and iPhone app. Only the requesting agent can read the pending question through MCP. This first slice displays choices as text until ticket 02 enables answering.

**Blocked by:** None (can start immediately)

**Status:** done

Acceptance criteria

- [x] An authenticated key with both `add_summary` and `get_today` can include an optional `decision` in `add_summary`. Keep the existing question text limit of 500 characters and up to three validated links. Ordinary calls and their results remain unchanged.
- [x] Require a `request_key`, two to four ordered `choices` with unique IDs and plain-text labels, and an absolute `expires_at` with a time zone, strictly in the future and at most seven days away. Request keys and choice IDs allow 1–64 letters, digits, hyphens or underscores. Trim labels, require 1–60 characters and reject case-insensitive duplicates. Reject the whole invalid request without creating a summary.
- [x] Return a stable decision ID. Persist the original request separately from ordinary summaries, with server creation time, authenticated display name and a private ownership reference tied to the issuing key. Preserve the request key for ticket 03. Older clients cannot clear a question as an ordinary summary.
- [x] The issuing key sees its pending question in the separate `get_today` collection `decisions`, with `id`, `requestKey`, `text`, `choices`, `expiresAt` and `status`. Neither ordinary summary array includes it. Other keys, including replacements and keys with identical names, cannot read it. Credentials and key hashes stay out of results, UI and logs.
- [x] Today mixes pending questions and ordinary items oldest first. Each question shows the agent, text, distinct links, local deadline and every choice. It counts once as open and prevents All clear. Omit ordinary check-off and Make task controls on questions. Preserve ordinary actions and Undo.
- [x] Update tool descriptions and fictional demo data. Exercise the MCP request handler with valid and malformed requests, missing permissions, revoked keys, same-name agents and ordinary summaries. Verify a reload preserves the question. Check long labels and links on a narrow phone and desktop.

## Comments

### 2026-12-12 — Implementation checks

- The MCP handler tests use fictional keys, an in-memory store and a controlled clock. They cover validation limits, ordinary calls, both permissions, same-name agents, revocation, replacement, repeated reads and private error handling. The shared brief tests cover mixed order and counts.
- Local backend synthesis confirmed a separate Decision table, an AppSync server timestamp, a conditional insert on absent ID and no user-pool create, update or delete grant. The ID binds the caller to the request key using a private HMAC secret derived after admission. The saved request retains its request key. Duplicate handling and expiry history belong to ticket 03.
- `node scripts/radar/decisions.mjs` passed in Chromium and WebKit with fictional data at 375 and 1216 pixels. It checks the local deadline, wrapping choices, links, open count after clearing ordinary items, Undo and reload. A separate simulated subscription supplied a question once, then the device's saved copy restored it after reload with the feed disconnected.
- `npm test` passed (1,786 tests), as did lint, the Web and iPhone builds, backend TypeScript and the Lambda runtime check. Checked both clients' paths in the interactive architecture diagram. No live AWS data, deployment or physical iPhone was used.
- Chromium's Radar `08-states.mjs` and `today-replay.mjs` passed, including ordinary Make task, Snooze and Undo. One replay timed out loading the archived baseline. The complete rerun passed.

- 2026-12-12 — PR #113 implements posting and displaying questions. All six acceptance checks passed.

### 2026-12-12 — PR #113 review follow-up

- The MCP request test reproduced two labels differing only by case and repeated spaces being accepted. The server now rejects both together, without posting a question or ordinary item. The tool schema and validator share identifier, label and count limits. The conditional answer write checks all positions up to that same maximum.
- A one-letter reference link measured 40.77 × 36 CSS pixels in Chromium before the fix. The phone and desktop checks now require at least 44 × 44 with separation from other actions. The Today replay uses the same list interface as the app.
