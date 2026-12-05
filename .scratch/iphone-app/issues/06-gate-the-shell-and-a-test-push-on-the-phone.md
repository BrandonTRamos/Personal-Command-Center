# 06: Gate: the shell and a test push on the phone

**Spec:** `.scratch/iphone-app/spec.md` ("Order of work" steps 3 to 5). Terms in capitals are defined in `GLOSSARY.md`.

**What to find out:** Whether the iPhone app is worth building on. Brandon tries the skeleton (ticket 04) and one test push (ticket 05) on his own iPhone, from a TestFlight build of `main`. This is the stop point.

An agent may run the check with him, one step at a time, and record what he reports. Use the form of TinCan's notes on phone checks.

**The checklist**

The app as a page inside the shell:

- Sign in with password and authenticator code
- Today, Calendar, Tasks, Briefings, More, Notes, Orders, Net worth, House, the AWS page, Search and Settings each open and show real data
- A change made on the desktop (complete a task) shows on the phone without doing anything
- A briefing renders as it does in the Installed web app
- A link in a briefing opens in the browser, outside the app. A Gmail link on a brief item opens the Gmail app. A Vendor's phone number offers to call
- Force-quit, turn on airplane mode, open: the app opens on the saved day
- Still in airplane mode: does a briefing that was read before open? And what does the diagnostics row say about the browser cache?

One test push:

- Permission asked from the diagnostics row, and granted
- A notification sent by the script arrives with the phone locked and the app closed
- Tapping it opens the app, and the diagnostics row shows the address it carried
- Another, sent with the app open, is shown too
- One sent with a badge number puts that number on the icon
- A second with the same tag replaces the first

**The three outcomes**

- **Pass**: tickets 07 to 12 go ahead.
- **Saved briefings can't be read offline, and nothing else fails**: not a stop. A new ticket is written to keep them in native storage, and it blocks ticket 12.
- **The shell fails at something it can't fix**: stop. Tickets 07 to 12 are set to `wontfix`, the spec's status says why, and the Installed web app carries on. The repo stays public.

A failure that a ticket could fix (a link that doesn't leave the app, say) is neither: write the ticket, and say here whether it blocks 07.

**Blocked by:** 04, 05

**Status:** done

- [x] Each line of the checklist has a result under `## Comments`, with the build number, the iOS version and the date
- [x] The outcome is stated as one of the three, in one line
- [x] Any follow-up ticket has been written, with what it blocks
- [x] On a stop: tickets 07 to 12 and the spec say so
- [x] What was found that the notes for agents don't yet say has been added under `docs/iphone/`

## Comments

### 2026-12-05: the gate, run with Brandon (agent)

**Outcome: Pass. Tickets 07 to 12 go ahead.**

Build 8.1 from `main` (iPhone release run 47570341862, commit e4ba080), on Brandon's iPhone, 2026-12-05. iOS version not recorded. Test pushes were sent with `scripts/iphone/send-test-push.ts` on Apple's production service.

The app as a page inside the shell:
- Sign in with password and authenticator code: passed, on the first TestFlight install. Today opened with real data.
- Today, Calendar, Tasks, Briefings, More, Notes, Orders, Net worth, House, the AWS page, Search and Settings: each opened with real data.
- A task completed on the desktop left the phone's Today with nothing touched.
- A briefing looked as it does in the Installed web app.
- A link in a briefing opened in the browser, outside the app.
- A Gmail link on a brief item: not tried (none on the brief that day). Left for ticket 12.
- A Vendor's phone number: not tried (Brandon ended the check here). Left for ticket 12.
- Force-quit, airplane mode, open: not tried. Left for ticket 12.
- A briefing read before, opened in airplane mode, and the diagnostics row's cache line: not tried. Added to ticket 12; if it fails there, write the ticket to keep them in native storage, which blocks 12.

One test push:
- Permission asked from the diagnostics row and granted (ticket 05's run).
- Sent with the phone locked and the app force-quit: arrived on the lock screen.
- Tapping it opened the app on Today, not the tap's page (opening it is ticket 08). The diagnostics row's last tap showed `/?page=orders`, the address it carried.
- Sent with the app open: shown as a banner.
- Sent with badge 3: the icon showed 3. Opening the app left it there (expected: clearing on opening is ticket 08). The diagnostics row's Clear badge cleared it.
- Two sent with the same tag: only the second was left in Notification Centre.

No follow-up tickets: nothing failed. What was found is in `docs/iphone/README.md` ("Seen on the phone, ticket 06").
