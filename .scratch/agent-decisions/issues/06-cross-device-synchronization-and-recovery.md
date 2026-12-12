# 06: Cross-device synchronization and recovery

**What to build:** Brandon can use Today on two devices and trust that both show the same result. If a connection drops while saving, the app checks what actually happened before inviting another attempt.

**Blocked by:** 04 — Dismiss questions, 05 — Snooze questions

**Status:** ready-for-agent

Acceptance criteria

- [ ] Two signed-in clients receive new questions and changes without manual reload. Reconcile live updates, resume, date changes, wake times and expiry. Older events or saved copies cannot replace newer state. Open and done counts agree for the same local day.
- [ ] After a failed or uncertain write, read the authoritative record before offering retry. Confirm the winning choice or explain dismissal, snooze or expiry. Offer a manual retry only when the question is still actionable. If unreachable, announce an unconfirmed result without implying the write failed or succeeded.
- [ ] Saved questions are read-only offline. Never queue or replay a choice, dismissal or snooze on reconnect. Refresh on recovery. Sign-out and confirmed session loss clear private copies and prevent a late request from restoring them.
- [ ] In an isolated environment, race two signed-in clients against one persisted decision through the authenticated write boundary. Exercise different answers, an answer against dismissal, a stale answer after snooze, duplicate taps and a lost response after commit. Verify the winning state and timestamp survive reload. Record evidence from real persistence as well as automated tests.
- [ ] Check the complete flow from posting through Today to repeated `get_today` reads. Only the issuing key sees the outcome, even when another key shares its display name. Document that agents track processed decision IDs, check deadlines and confirm availability before acting.
- [ ] Verify narrow phone and desktop layouts with fictional data, including long choices, keyboard focus, accessible feedback, reference links, offline recovery and ordinary summary actions alongside questions. Check that answering leaves House bookings unchanged and that Briefings and Notes research still work.
