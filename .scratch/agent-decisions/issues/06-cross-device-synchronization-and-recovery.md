# 06: Cross-device synchronization and recovery

**What to build:** Brandon can use Today on two devices and trust that both show the same result. If a connection drops while saving, the app checks what actually happened before inviting another attempt.

**Blocked by:** 04 — Dismiss questions, 05 — Snooze questions

**Status:** done

Acceptance criteria

- [x] Two signed-in clients receive new questions and changes without manual reload. Reconcile live updates, resume, date changes, wake times and expiry. Older events or saved copies cannot replace newer state. Open and done counts agree for the same local day.
- [x] After a failed or uncertain write, read the authoritative record before offering retry. Confirm the winning choice or explain dismissal, snooze or expiry. Offer a manual retry only when the question is still actionable. If unreachable, announce an unconfirmed result without implying the write failed or succeeded.
- [x] Saved questions are read-only offline. Never queue or replay a choice, dismissal or snooze on reconnect. Refresh on recovery. Sign-out and confirmed session loss clear private copies and prevent a late request from restoring them.
- [x] In an isolated environment, race two signed-in clients against one persisted decision through the authenticated write boundary. Exercise different answers, an answer against dismissal, a stale answer after snooze, duplicate taps and a lost response after commit. Verify the winning state and timestamp survive reload. Record evidence from real persistence as well as automated tests.
- [x] Check the complete flow from posting through Today to repeated `get_today` reads. Only the issuing key sees the outcome, even when another key shares its display name. Document that agents track processed decision IDs, check deadlines and confirm availability before acting.
- [x] Verify narrow phone and desktop layouts with fictional data, including long choices, keyboard focus, accessible feedback, reference links, offline recovery and ordinary summary actions alongside questions. Check that answering leaves House bookings unchanged and that Briefings and Notes research still work.

## Comments

### 2026-12-12 — PR #113

- Verified the branch started at `31da5d4` with tickets 01–05. Both layouts now refresh the signed-in list every 15 seconds while visible, on return, reconnect and day change. Direct table writes emit no model events. The shared rules retain newer revisions and cover exact wake, expiry, stale pages, reused IDs and the midnight done count on a 25-hour day.
- Reproduced an automatic second POST after a simulated 503 following commit. The same test with the single-request transport sent one mutation. An authenticated `decisionStatus` read recovered Morning at `2026-12-12T17:32:58.125Z`. Reloading both clients and reading `get_today` again preserved that result. The other key, also named Twin, received an empty list. Agent guidance in `docs/connect-grokbot.txt` covers processed IDs, deadlines and availability.
- Ran `scripts/radar/decision-sync.mjs` with separate 375 and 1216 pixel contexts, fictional sessions, the synthesized GraphQL schema, real Amplify client, MCP handler and key authentication, response Lambda handler and disk-backed DynamoDB Local 3.3.2 in a loopback-only namespace. Both clients picked up the post and answer without reload. In Chromium, Afternoon won against Morning at `2026-12-12T17:33:15.600Z` and Morning won against Dismiss at `2026-12-12T17:33:15.914Z`. Fresh authenticated reads after reloading both clients matched each winner and timestamp. WebKit also preserved both timestamps on reload. An earlier WebKit run exercised a winning dismissal at `2026-12-12T17:30:30.346Z`.
- A double tap produced one answer attempt. A snooze won before that attempt reached the handler. A dropped dismissal response with the status query unreachable stayed unconfirmed across reload. Restoring reads confirmed it without replay. Offline controls were disabled, counts converged on reconnect, and delayed responses after sign-out and confirmed session loss restored no saved data.
- Chromium and WebKit passed `decisions.mjs`, `decision-snooze.mjs` and `decision-expiry.mjs`. Checked long choices, links, touch, focus, live feedback, unavailable and pending results, manual retry, ordinary Undo, and unchanged House bookings before and after answering. Chromium passed `today-replay.mjs`, `briefings-notes.mjs --replay --notes --layout`, the full maintenance check and browser security tests. The interactive diagram highlighted both clients and the read and write paths without overlaps.
- The full suite passed 1,805 tests. All 11 opt-in persistence tests passed separately. The unrelated Briefings preview timing test initially took 272 ms against a 200 ms budget under concurrent browser load, then passed in isolation and in the full rerun without changes. Lint, backend TypeScript, Web and iPhone builds passed.
- Local synthesis verified 13 Node.js 24 functions and one Python 3.13 function. This change adds one authenticated query on the existing function and GetItem on its Decision table. No new function or table. Polling adds about 240 list requests per visible hour per client for a single page, plus return and recovery reads. Actual usage and cost depend on activity and table size. The local adapter simulates identity, model listing, network failures and connectivity. No live Cognito, AppSync, cloud data, deployment or physical device checks.
