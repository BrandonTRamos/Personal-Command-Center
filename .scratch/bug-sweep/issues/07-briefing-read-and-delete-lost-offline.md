# 07: Reading or deleting a briefing offline doesn't stick

**What to build:** Marking a briefing read and deleting a briefing either reach the server or tell the user they didn't. A briefing read offline stays read once the phone is back online. A delete that can't be saved puts the briefing back and shows the usual red "Couldn't …" message.

**How it shows up today:** Open a saved briefing with no connection (offline reading is a supported feature). Its unread dot goes away. Back online, the dot returns and the Briefings tab shows unread again. Delete a briefing offline: it disappears, then silently comes back later. If a delete fails halfway, the briefing stays in the list but won't open ("no longer available").

**Why (found by reading the code):** Both changes are shown at once and sent without checking the result, so a failure is never noticed or retried, and the next list from the server overwrites what was shown. The list saved on the device isn't updated either, so reopening the app offline shows the old state. The same hook also ignores a failed load: with no connection and nothing saved, the screen says "Loading…" forever.

**Blocked by:** None (can start immediately).

**Parallel:** Safe alongside every other ticket in this sweep (it only touches the briefings list and its saved copy). Every ticket adds a CHANGELOG line, so expect a small conflict there on merge; keep both lines.

**Status:** done

- [x] A briefing opened offline is recorded as read once the app is online again, without having to reopen it
- [x] The saved list on the device reflects reads and deletes, so reopening offline shows them
- [x] A delete that fails brings the briefing back with the red save-error message
- [x] A delete never leaves a briefing listed without its page
- [x] With no connection and no saved briefings, the screen says so instead of "Loading…"
- [x] The decision logic lives in a pure, tested module (hooks aren't tested in this repo)

## Comments

- 2026-11-20: Fixed in PR #39, merged to main. Every acceptance box above is ticked.
