# 01: Post and display questions

**What to build:** An agent can ask a time-limited question in Your brief. Brandon can see who asked, compare the choices and open supporting links on the Web app and iPhone app. Only the requesting agent can read the pending question through MCP. This first slice displays choices as text until ticket 02 enables answering.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

Acceptance criteria

- [ ] An authenticated key with both `add_summary` and `get_today` can include an optional `decision` in `add_summary`. Keep the existing question text limit of 500 characters and up to three validated links. Ordinary calls and their results remain unchanged.
- [ ] Require a `request_key`, two to four ordered `choices` with unique IDs and plain-text labels, and an absolute `expires_at` with a time zone, strictly in the future and at most seven days away. Request keys and choice IDs allow 1–64 letters, digits, hyphens or underscores. Trim labels, require 1–60 characters and reject case-insensitive duplicates. Reject the whole invalid request without creating a summary.
- [ ] Return a stable decision ID. Persist the original request separately from ordinary summaries, with server creation time, authenticated display name and a private ownership reference tied to the issuing key. Preserve the request key for ticket 03. Older clients cannot clear a question as an ordinary summary.
- [ ] The issuing key sees its pending question in the separate `get_today` collection `decisions`, with `id`, `requestKey`, `text`, `choices`, `expiresAt` and `status`. Neither ordinary summary array includes it. Other keys, including replacements and keys with identical names, cannot read it. Credentials and key hashes stay out of results, UI and logs.
- [ ] Today mixes pending questions and ordinary items oldest first. Each question shows the agent, text, distinct links, local deadline and every choice. It counts once as open and prevents All clear. Omit ordinary check-off and Make task controls on questions. Preserve ordinary actions and Undo.
- [ ] Update tool descriptions and fictional demo data. Exercise the MCP request handler with valid and malformed requests, missing permissions, revoked keys, same-name agents and ordinary summaries. Verify a reload preserves the question. Check long labels and links on a narrow phone and desktop.
