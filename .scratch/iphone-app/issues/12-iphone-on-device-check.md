# 12: iPhone on-device check

**Spec:** `.scratch/iphone-app/spec.md` ("The on-device check"). Terms in capitals are defined in `GLOSSARY.md`.

**What to find out:** Whether the iPhone app can replace the Installed web app on Brandon's iPhone. He runs this on his own phone, in normal use over several days, from a TestFlight build of `main` that has tickets 07 to 11. Passing it is what makes the first version done.

An agent may run the check with him, one step at a time, and record what he reports. Some lines need days to pass: record each as it is seen.

**Before starting:** turn notifications off in the Installed web app, so that each one arrives once. Leave the Installed web app on the phone until the check has passed.

**The checklist**

The gate's checks again (ticket 06), on the finished app:

- Sign in. Every screen opens with real data. A change made on the desktop shows without doing anything
- A briefing renders. A link in it, a Gmail link and a Vendor's phone number each leave the app
- It opens in airplane mode on the saved day
- Still in airplane mode, a briefing read before opens (not tried at the gate, ticket 06; if it fails, write the ticket to keep saved briefings in native storage, which blocks this one)

Notifications:

- Turned on in Settings, which says on
- A task reminder at its time, with the phone locked
- An agent's order update, a new briefing, and a research answer, each as they happen
- One with the app open is shown too
- Tapping each opens what it is about, with the app closed and with it open
- A second order update replaces the first
- The badge shows a number while the app is closed, and clears on opening
- Off and on again in Settings, then a notification
- The morning brief arrives at its time on a day in normal use
- The desktop browser still gets its notifications

Signing in:

- Still signed in after several days, after a restart of the phone, and after an update from TestFlight
- Sign out: a notification on the lock screen goes, and the badge clears. Sign in again, turn notifications on, and one arrives

Up to date:

- After a merge, the banner shows. It opens TestFlight. After updating, it is gone

The same app:

- Import from Fidelity with the made-up file
- Copy on an event's notes
- The date picker on New task
- Drag to reorder on Today
- A swipe on a task, and a sheet closed with a swipe down
- The theme follows the phone, and the picker overrides it
- Hide amounts on Net worth is remembered

The Web app at the desk: unchanged.

**When it passes**

- Brandon removes the Installed web app from the phone
- The spec's status becomes done
- `GLOSSARY.md` says that the Installed web app is retired on the iPhone in favour of the iPhone app
- No web code is removed: the desktop still uses the service worker, the Refresh banner and web push

A line that fails gets a ticket, and this one stays open until it passes.

**Blocked by:** 08, 09, 10, 11 (and the saved-briefings ticket, if ticket 06 wrote one)

**Status:** ready-for-human

- [ ] Each line of the checklist has a result under `## Comments`, with the build number, the iOS version and the date
- [ ] Every failure has a ticket, and each of those is done
- [ ] The Installed web app is off the phone
- [ ] The spec's status and `GLOSSARY.md` are updated, and `CHANGELOG.md` says that the iPhone app has replaced the Installed web app on the phone

## Comments
