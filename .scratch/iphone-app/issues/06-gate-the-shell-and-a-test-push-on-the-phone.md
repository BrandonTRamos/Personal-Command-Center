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

**Status:** ready-for-human

- [ ] Each line of the checklist has a result under `## Comments`, with the build number, the iOS version and the date
- [ ] The outcome is stated as one of the three, in one line
- [ ] Any follow-up ticket has been written, with what it blocks
- [ ] On a stop: tickets 07 to 12 and the spec say so
- [ ] What was found that the notes for agents don't yet say has been added under `docs/iphone/`

## Comments
