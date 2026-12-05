# Command Center: iPhone app

**Status:** ready-for-agent

**Tickets:** `issues/01` to `issues/12`. The table under "Order of work" says what blocks what. Tickets 01 and 03 can start at once.

Scoped 2026-12-05 with Brandon. Terms in capitals (**Web app**, **iPhone app**, **Installed web app**) are defined in `GLOSSARY.md`. The decisions follow `docs/adr/0004-the-repo-is-public.md` and `docs/adr/0005-iphone-app-is-a-bundled-shell-with-apple-push.md`.

The precedent is TinCan's iPhone app, in the Podcasts repo: its spec (`.scratch/tincan-iphone-app/spec.md`), its ADR 2 and its notes for agents (`docs/iphone/`). Read those before writing tickets here. Where this spec says "as TinCan does", that repo's `main` is the reference.

## Problem Statement

On my iPhone, Command Center is an Installed web app. It works: every iPhone problem met so far got a workaround. But a web page can't do the things I want next on the phone: a widget for today, a Face ID lock on opening, adding a note from another app's share sheet.

I am already in the Apple Developer Program, and TinCan is on my phone as a real app built with no Mac. I want Command Center there the same way.

## Solution

The iPhone app shows the same screens as the Web app, from the same code, inside a native shell. The first version does what the Installed web app does today and nothing more. It is groundwork: the native extras come in later specs.

Two things are different on the iPhone. Notifications come through Apple's push service, because web push doesn't work inside a shell. And my sign-in is kept in the iPhone's keychain, so that iOS clearing web storage never signs me out.

The Web app stays as my desktop client, unchanged. Both talk to the same backend.

The app is for my phone only. It is built in the cloud and reaches my phone through TestFlight. So that those builds cost nothing, the repo becomes public, after an audit.

The bare shell and one test push are tried on my phone before anything is built on them. The first version is done when a full check passes on my phone. Until then the Installed web app stays.

## User Stories

### Going public

1. As Brandon, I want the whole history audited before the repo is public, so that nothing I'd regret is published for good.
2. As Brandon, I want to read what the audit found and make the repo public myself, so that the one step that can't be undone is mine.
3. As Brandon, I want outsiders' pull requests unable to run my workflows with secrets, start an Amplify build or deploy anything, so that being public gives nobody a way in.
4. As Brandon, I want the rule for what may never be committed written where agents read it, so that a later session doesn't publish something private.

### Getting it onto the phone

5. As Brandon, I want the iPhone app built and signed in the cloud, so that I need no Mac.
6. As Brandon, I want every merge to `main` that changes the app to build the iPhone app and deliver it to my phone, so that both clients move together.
7. As Brandon, I want a notes-only merge to make no build, so that a docs change doesn't put a new build in TestFlight.
8. As Brandon, I want to build a branch and install it on my phone before it is merged, so that native code is tried on a real device first.
9. As Brandon, I want every pull request to compile the iPhone app, so that a Swift mistake shows before merge.
10. As Brandon, I want the app to keep opening past TestFlight's 90-day expiry without my remembering, so that it never stops working.
11. As Brandon, I want my Apple signing credentials out of reach of anyone else's code, so that the public repo can't be used to sign as me.
12. As Brandon, I want nothing Apple-related committed, so that a key can't leak through the history.
13. As Brandon, I want the manual Apple steps written down, with how to renew what expires, so that I can repeat them in a year.
14. As Brandon, I want the app named Command with the radar icon on my home screen, so that it is the app I know.
15. As Brandon, I want the builds to cost nothing beyond the developer programme fee I already pay, so that a second client adds no running cost.

### The same app

16. As Brandon, I want every screen the Web app has on the phone (Today, Calendar, Tasks, Briefings, More, Notes, Orders, Net worth, House, AWS, Search, Settings), so that nothing is missing.
17. As Brandon, I want everything to behave as it does in the Installed web app (swipes, sheets, drag to reorder, the date picker, the theme, Hide amounts, Import from Fidelity), so that I don't learn a second app.
18. As Brandon, I want a change to the Web app to reach the iPhone app from the same merge, so that the two never drift apart.
19. As Brandon, I want live changes (an agent's new brief item, a task completed on the desktop) to show without my doing anything, so that the phone is as current as it is now.
20. As Brandon, I want the app to open at once from its own files and show my saved day, with or without a network, so that a slow connection never holds up launch.
21. As Brandon, I want links to leave the app as they do now (web links in the browser, Gmail links in the Gmail app, a Vendor's phone and email in Phone and Mail), so that the shell never traps me on someone else's page.
22. As Brandon, I want briefings to render as they do now, and to be as closed off from the app and its sign-in as they are now, so that an agent's page can't reach my data on the phone either.
23. As Brandon at my desk, I want the Web app to work exactly as it does today, so that the iPhone app costs me nothing there.

### Notifications

24. As Brandon, I want every notification the app sends today on the iPhone app (the morning brief, event and task reminders, follow-ups, new briefings, order updates, House bookings, research and answers, failed builds), with the same wording and timing, so that moving over loses none of them.
25. As Brandon, I want them to arrive with the phone locked and the app closed, so that a reminder reaches me when I'm not looking at the app.
26. As Brandon, I want tapping one to open the screen it is about (a briefing, a note, Orders, a House Job, the AWS page), whether the app was open or closed, so that I land on what it told me about.
27. As Brandon, I want a newer notification about the same thing to replace the older one, so that an order's updates don't pile up.
28. As Brandon, I want the number on the app icon to count what agents added since I last opened the app on this phone, and to clear when I open it, so that it means what it means now.
29. As Brandon, I want Settings > Notifications to turn them on and off for this phone and say honestly which it is, including "Unable to verify" when the server can't be asked, so that I never think they're on when nothing would arrive.
30. As Brandon, I want the switches for what is sent and when to apply to the iPhone app as they do to every device, so that there is one set of settings.
31. As Brandon, I want a phone whose registration was lost to be registered again by itself, with no prompt, so that notifications don't stop without my knowing.
32. As Brandon, I want notifications in my desktop browser to carry on as now, so that the iPhone app takes nothing away at my desk.
33. As Brandon, I want to get each notification once on my phone, not once from each app, when I move over, so that the move doesn't double every reminder.

### Signing in

34. As Brandon, I want to sign in with my one account, password and authenticator code as now, so that there is nothing new to set up.
35. As Brandon, I want to stay signed in across launches, updates and weeks of not opening the app, for the 30 days a session lasts today, so that iOS clearing web storage never signs me out.
36. As Brandon, I want signing out to remove my sign-in, this phone's registration for notifications, its badge, its delivered notifications and its saved data, so that I can take access off the phone.

### Knowing it is up to date

37. As Brandon, I want the iPhone app to tell me when a newer version has been deployed than the one I'm running, so that I don't report a bug that is already fixed.
38. As Brandon, I want that message to open TestFlight, so that updating is two taps.

### Deciding whether to go on

39. As Brandon, I want the bare shell and one test push tried on my phone before anything is built on them, so that a dead end costs little.
40. As Brandon, I want the Installed web app to keep working until the iPhone app has passed its check, so that I am never without the app.

## Implementation Decisions

### Shape

- One repo, one codebase, two clients. The iPhone app is a native shell (Capacitor) around the same built files as the Web app. The native project and the Swift code live in this repo.
- The web code is bundled inside the app, not loaded from the live site.
- The iPhone build leaves out the service worker, the home-screen install pieces and the Refresh banner. None of them apply inside the shell. It has the build banner instead (below).
- Home-screen name Command, as the Installed web app's is. Bundle ID `com.brandontramos.commandcenter`. The existing radar icon.
- iPhone only, iOS 27 as the minimum, portrait as now. No iPad layout.
- The Web app's build must not change because of any of this. Check it as TinCan's ticket 01 did, by comparing the built files before and after.

### Going public

- A proper secret scanner over every commit on every branch and pull request, a look at each committed image, and the commit messages read. A pattern search on 2026-12-05 found no keys, tokens or calendar link; it did not look at images or messages.
- The history is rewritten only if a real secret is found. A secret found is also rotated, whatever happens to the history.
- Accepted as public, and left where they are: see ADR 0004.
- Settings before the flip: secret scanning and push protection on; workflows from outsiders' pull requests need approval and get no secrets; `main` can only change through a pull request; Amplify makes no builds for pull requests; the signing environment limited to named branches (see Delivery).
- `AGENTS.md` gains the rule for what is never committed, and says that the repo is public.
- The flip itself is a `ready-for-human` step, after Brandon has read the audit's findings.

### Seams

- **The native bridge** is the one new seam: a single interface through which the iPhone app reaches native code. It covers notifications (permission, the phone's Apple push address, the notification the app was opened from, the badge, clearing delivered notifications), sign-in token storage and opening TestFlight. Nothing else touches native code. Tests get a fake of it.
- **Notifications on a device** already have a seam: the device registration rules take what they need from the browser as arguments. The iPhone app gives them native answers instead: whether this phone is registered with Apple, registering it, and its address. The rules, and what Settings shows, don't change.
- **Delivery** is the one new seam on the backend. Today the notify function sends each notification inline. That part becomes a rule which is handed its senders (web push, Apple) and decides which device gets which kind, what counts as sent, and which dead addresses are forgotten. The function passes it the real senders. Planning what to send stays as it is.
- **Where a tap goes** already has a seam: a pure rule turns a notification's address into a screen. Only how the address arrives differs (from native code, not the service worker).
- The keychain sign-in and the build banner are small rule modules of their own. Each takes the native bridge, and whatever else it needs from outside, as arguments.
- The app asks which client it is only where these are assembled, and for the pieces the iPhone build leaves out. No client checks in screens.
- Our own Swift, in this repo: small plugins for notifications and the keychain. No npm plugin goes into the signed build, as in TinCan.

### Notifications

- The notify function sends each planned notification to every device: by web push to browsers as now, and to Apple for iPhone-app devices. What is planned, when, the settings and the log that stops repeats are untouched. A notification counts as sent when at least one device got it, as now.
- Sent straight to Apple from the notify function. No new AWS service.
- A device record says which kind it is. An iPhone-app record holds the phone's Apple push address. (The record requires web push's three fields today; how it changes is for the ticket.)
- Each notification carries, as now: title, body, where a tap goes, the tag that lets a newer one replace it, and the badge count. It expires after 15 minutes if undelivered, as now.
- An address Apple says is dead is forgotten, as a dead web push address is.
- One new secret set: Apple's push key and the IDs that go with it. All of them are Amplify secrets, none is in the repo. With the secret unset (the sandbox, or before setup), Apple devices are skipped and web push is unaffected.
- On the phone: permission is asked from the Settings switch, as now. The address is checked on each launch, since Apple can change it. A notification is shown while the app is open too, as now.
- A tap passes the same address the service worker passes today (`/?briefing=<id>`, `/?note=<id>`, `/?page=orders`, `/?house=<Job id>`, `/?page=aws`), on a cold launch and when the app is already open. The existing rules that turn that address into a screen are reused.
- The badge is cleared on opening and its "last seen" time recorded, as now.
- Both clients can be registered on the phone while the Installed web app is still there, and each would then notify. Nothing is built to prevent that: the on-device check has Brandon turn the Installed web app's notifications off.
- A notification already on its way when Brandon signs out may still show. Accepted: stopping it needs a second native component. Signing out clears the ones already delivered.

### Sign-in and local data

- Same single Cognito account, password and authenticator code. No backend change.
- Sign-in tokens are kept in the keychain, not in web storage, following TinCan's `docs/iphone/sign-in.md`: read before anything asks for a token, a keychain that can't be read is not taken for being signed out, tokens moved once from web storage, and no token ever logged.
- A session lasts 30 days from sign-in, as now. The keychain doesn't make it longer.
- The saved copies that make launch instant (tasks, the brief, events and the rest) stay in web storage: they can be rebuilt.
- Saved briefings use a browser cache that may not exist inside the shell. The app already copes when it is missing: briefings then open only with a network. Whether it exists is checked at the gate. If it doesn't, keeping them in native storage is a ticket, not a stop.

### The build banner

- The iPhone app knows the commit it was built from. The deploy publishes a small file on the live site that names the commit it deployed, as TinCan's does.
- On opening and on return, the app compares the two. When they differ: "A newer version is ready · Open TestFlight", in the Refresh banner's place.
- The message can show a few minutes before TestFlight has the build, since the deploy and the build run side by side. Accepted.
- The file is read from a different address than the app's own pages, which a web page isn't normally allowed to do: the ticket either reads it natively or has the live site allow it.
- A check that fails (offline) shows nothing.

### Security in the shell

- The live site's protections come from hosting headers, which don't apply to bundled files. The iPhone build's page carries the same content security policy itself.
- Briefings keep their sandbox and their own policy, unchanged. `docs/security.md` is read before touching any of this, and updated.
- Capacitor's logging is off in every build, as in TinCan, so that no token is printed.

### Delivery

- TinCan's pipeline, adapted: its workflows, its build and release scripts, its setup script, its check that the build matches what is deployed, and its way of reading production's configuration from the live site (this repo's backend configuration is not committed either).
- Builds run on GitHub Actions macOS runners, free once the repo is public.
- Pull requests: an unsigned compile-only build with no secrets.
- Signed builds: on push to `main`, on a schedule twice a month, and when Brandon starts one by hand from `main` or a branch. Never on `pull_request`. A notes-only merge (`[skip-cd]`) makes none.
- Signing secrets live in a GitHub environment limited to `main` and a branch pattern. The skeleton ticket picks the pattern to fit how branches are named here.
- Delivery is TestFlight internal testing: no App Review, no device registration.
- A new app in Apple's portal, with notifications turned on for its bundle ID, and its own profile. Preference: sign with the certificate TinCan already uses. Fallback: a new one.
- The build number comes from the workflow run.

### Day-to-day development

- Screens and logic are developed in the browser on Linux exactly as now. Demo mode still works.
- Native behaviour is tried on the phone from a TestFlight build of the branch. Each Swift change costs a cloud build.
- A branch build runs against production's backend. So a change that needs a backend change (the notify function) can't be tried on the phone until that change is deployed.

### Order of work

1. **Audit and go public.** Ends with Brandon's click.
2. **Skeleton**: today's Web app, bundled in the shell, signed in the cloud, on the phone through TestFlight. Kept whatever happens next.
3. **Gate, on the phone**, by Brandon:
   - Sign in with the authenticator code. Each screen opens. A live change made on the desktop shows.
   - A briefing renders. A link in it, a Gmail link and a Vendor's phone number each leave the app.
   - It opens in airplane mode on the saved day. Saved briefings: can they be read offline?
   - One test push, sent by hand from a script with a first cut of the native notifications code: it arrives with the phone locked, a tap opens a named screen, the badge shows.
4. **If it passes**: notifications from the notify function, the Settings switch, the badge, sign-out; the keychain sign-in; the build banner.
5. **If it fails** at something a shell can't fix: the tickets not yet done are set to `wontfix` and the Installed web app carries on. The repo being public is the only thing not undone. Saved briefings failing alone is not a stop.
6. **On-device check**, by Brandon. Passing it is what makes the first version done. He then turns the Installed web app's notifications off and removes it from the phone.

No web code is removed afterwards: the desktop still uses the service worker, the Refresh banner and web push.

Each ticket names the tickets that block it. The next ticket is the lowest-numbered one that is `ready-for-agent` and whose blockers are all done. Tickets marked (Brandon) are `ready-for-human`.

| Ticket | Blocked by |
|---|---|
| 01 Audit the repo for going public | none |
| 02 Make the repo public (Brandon) | 01 |
| 03 The notify function is handed its senders | none |
| 04 iPhone pipeline skeleton | 02 |
| 05 A test push from a script | 04 |
| 06 Gate: the shell and a test push on the phone (Brandon) | 04, 05 |
| 07 Notifications reach the iPhone app | 03, 06 |
| 08 A tap opens what it is about, and the badge counts | 07 |
| 09 The phone's registration is kept right | 07 |
| 10 Stay signed in on the iPhone app | 06 |
| 11 The iPhone app says when a newer version is ready | 06 |
| 12 iPhone on-device check (Brandon) | 08, 09, 10, 11 |

Ticket 03 is a prefactor that needs nothing else and keeps its value if the gate fails. A ticket to keep saved briefings in native storage is written only if ticket 06 finds they can't be read offline, and it then blocks ticket 12.

### Docs

- `AGENTS.md`: the two clients, the native bridge, notifications by kind of device, the pipeline, the new secret, that the repo is public, and what is never committed.
- `docs/architecture.html` and `docs/architecture.svg`: Apple's push service, the cloud builds and TestFlight.
- `docs/security.md`: the public repo, the keychain, the policy inside the shell.
- `docs/push-notifications.txt`: Apple's key and how to renew it.
- `docs/iphone/`: notes for agents, as TinCan has, starting from what its notes already settle.
- `README.md`: how the iPhone app is built and released, and the manual Apple steps.
- `CHANGELOG.md`, in plain language, with each PR.

## Testing Decisions

### What makes a good test here

- This repo tests pure modules: logic is kept out of hooks and components and is given what it needs as arguments. The iPhone work follows that. A rule that needs the phone takes the native bridge as an argument and is tested with the fake.
- A test checks what leaves at the edges: what is asked of native code, what is written to the backend, what is sent to Apple. It doesn't look inside.
- Two new seams, agreed with Brandon: the native bridge on the phone and delivery in the notify function. The two existing ones (device registration, where a tap goes) are reused. Tests are written at those four and nowhere lower.
- There is no test that drives the screens over a fake bridge, as TinCan's do. This repo has no seam for rendering the whole app in a test, and building one is a large change that the iPhone app doesn't need. The phone checks cover what that leaves.

### Where the tests sit

- **Notifications on a device** (existing seam): the existing registration tests, run again with native answers. On, off, blocked, unable to verify, a failed turn-on undone, a lost registration restored, a changed address, sign-out.
- **Sending** (the delivery seam, with stand-in senders): which devices get which kind; what is sent to Apple for each notification (title, body, where a tap goes, the tag, the badge, the expiry); a dead address forgotten; the secret unset; one kind failing not stopping the other; sent only when a device got it. The call to Apple itself is thin and not unit tested.
- **Opening from a notification**: the existing targets, from a cold launch and with the app open.
- **Sign-in**: TinCan's cases over a fake keychain: kept across a relaunch with web storage emptied, moved once, a keychain that can't be read, signing out at each step.
- **The build banner**: same commit, a newer one, a check that fails.
- **Client builds**: the iPhone build has no service worker, manifest or Refresh banner and carries its policy; the Web app's build is unchanged.
- **Swift, compiled** on every pull request. **Swift, unit tested** where logic can be separated from Apple's classes.
- **The phone**: what only a real iPhone can show is checked by Brandon, as `ready-for-human` tickets with a checklist and results under `## Comments`.
- `npm test`, `npm run lint`, `npm run build` and the backend type-check pass as now. The runtimes check needs no run: no function is added.

### Prior art

- The device registration tests: rules given stand-ins for the browser and the server, asserting on the state Settings would show and on what was saved. The native answers, the keychain sign-in and the build banner follow that form.
- The notification planning tests: what is sent and when, in the app's time zone. Delivery's tests sit beside them and start where planning ends.
- The tests for saving a Fidelity upload and for pending changes: rules handed their writes, with a failing one in the middle. Delivery's "one kind failing" cases follow them.
- The backend's Node.js version tests and the runtimes check: a build's output inspected without deploying. The client-build tests follow them, as do TinCan's.
- TinCan's sign-in tests, over a fake keychain and a fake Cognito, for the keychain cases.
- The House and Net worth browser checks, and TinCan's on-device tickets, for the form of a check Brandon runs.

### The on-device check

- The gate's checks again, on the finished app.
- A real notification of each kind that can be made to happen: a task reminder at its time, an agent's order update, a briefing, a research answer. Locked, and with the app open.
- A newer notification replacing an older one. The badge counting, and clearing on opening.
- Notifications off and on again in Settings. Sign out and in again, then a notification.
- Still signed in after several days, and after an update from TestFlight.
- The build banner after a merge, and gone after updating.
- Import from Fidelity with the made-up file, Copy on an event's notes, the date picker on New task, drag to reorder, the theme following the phone.
- The desktop Web app: unchanged, with its own notifications.

## Out of Scope

- Anything Command Center doesn't do today: widgets, a Face ID lock, the share sheet, Siri, Live Activities, opening one exact email in Gmail
- A longer session than 30 days
- The public App Store, other testers, other people's devices
- iPad, Apple Watch, Android, a desktop app
- A native look: the screens stay the Web app's
- Updating the web code inside the app over the air, without a new build
- Stopping a notification that was already on its way at sign-out
- Preventing both clients notifying on one phone
- Removing web code after the move
- Any backend change other than sending to Apple and the device record's kind

## Further Notes

- **Cost**: nothing new. The developer programme fee is already paid for TinCan, public-repo macOS runners and TestFlight are free, and Apple charges nothing for push. If the repo were private again: roughly $0.06 to $0.08 a minute of cloud Mac, a figure that was not confirmed.
- **Infrastructure changed**: one field more on device records, one new secret set, and one small published file from the deploy. No new function, table, schedule or AWS service.
- **Biggest risk**: less than TinCan's. Push through Apple is well trodden. The unknowns are how the app behaves as a page inside the shell, which the gate tries, and writing Swift through cloud builds, which Brandon has found tolerable.
- **Found on 2026-12-05, not tried on a device**:
  - Web push doesn't work in an app's web view (an Apple engineer, on Apple's forum). Only Safari and Installed web apps get it.
  - A service worker can't run from the shell's own address.
  - Whether the browser cache that saved briefings use exists there was not established.
  - TestFlight builds are expected to use Apple's production push service. The gate shows it.
  - Apple limits the tag that lets one notification replace another to 64 bytes. Some of today's tags may be longer (a build's app, branch and job). The sending ticket checks, and shortens them the same way every time if so.
  - GitHub turns off schedules in a public repo after 60 days with no activity, so the twice-monthly build can lapse in a quiet spell. TinCan has the same gap, written in its README.
  - This repo had 122 merges in the 30 days before, and 4 in the last 7.
- **Decided by Brandon in discussion**: the iPhone and not the desktop; matching today first with extras later; notifications in the first version through Apple, with the backend change; bundling, with a build per merge; making the repo public, by an audit and with history kept; 30 days signed in; the order and the gate, with saved briefings not a stop; the build banner; where the tests sit (two new seams, no whole-app test seam).
- **Taken from the agent's recommendations in one go**, open to change as they come up: the name, bundle ID and device; what the iPhone build leaves out; our own Swift and no plugins; sending straight to Apple; the device record's kind; nothing built against both clients notifying; a notification in flight at sign-out; the policy inside the shell; TinCan's pipeline and its guards; removing no web code; the list under Out of Scope.
