# 07: Notifications reach the iPhone app

**Spec:** `.scratch/iphone-app/spec.md` ("Seams", "Notifications"). The decision is in `docs/adr/0005-iphone-app-is-a-bundled-shell-with-apple-push.md`. Terms in capitals are defined in `GLOSSARY.md`.

**What to build:** Brandon turns notifications on in Settings in the iPhone app, and from then on every notification Command Center sends reaches his phone through Apple, with the phone locked and the app closed. This is the tracer bullet: the phone, the device record, the notify function and Apple, end to end. Notifications in his desktop browser carry on untouched.

**On the phone.** The Settings switch works as it does in the Web app, over the native bridge from ticket 05. The existing device registration rules decide what it shows. They are handed Apple's answers in place of the browser's: whether this phone has permission, registering it, and its Apple push address. So on, off, blocked and "Unable to verify" mean what they mean today, a failed turn-on is undone, and a tap checks again. Where the switch can't be used, it says why in words that fit an iPhone app (blocked: allow notifications for Command in the iPhone's Settings). Ticket 05's diagnostics row is removed.

**The device record** says which kind it is: a browser, reached by web push, or the iPhone app, reached through Apple with the phone's Apple push address. The record requires web push's three fields today. How it changes is this ticket's decision, within two limits: every existing record stays valid and keeps receiving, and a Web app still running the version from before the deploy can still register.

**The notify function.** Delivery (ticket 03) is handed a second sender, which sends straight to Apple with the rule from ticket 05. No new AWS service. What is planned, when, the settings and the log that stops repeats don't change. Across both kinds:

- A notification counts as sent when at least one device of either kind got it
- One kind failing doesn't stop the other
- An address Apple says is gone is forgotten, as a gone web push address is
- With Apple's secrets unset (the sandbox, or before Brandon sets them), iPhone-app devices are skipped, this is logged once per run, and web push is unaffected. Amplify leaves placeholder text in an unset secret: treat that as unset
- With only iPhone-app devices and no browser ones, notifications are still planned and sent

Each notification carries what it does today: title, body, where a tap goes, the tag, the badge count, and a 15-minute expiry. What the phone does with a tap and with the badge is ticket 08.

**Brandon's part:** putting Apple's push key and its IDs into Amplify's secrets, in the console. They are never pasted in chat, and none is in the repo, the IDs included.

**Trying it on the phone.** A build runs against production's backend, so the phone check comes after this is merged and deployed: Brandon turns the switch on, sets a task reminder a few minutes ahead, locks the phone, and it arrives.

**Infrastructure:** the device records' table gains what it needs to hold the kind and the Apple address (the table is updated at deploy; no new table). One new set of Amplify secrets for the notify function. The notify function calls Apple's push service, a new outside service, straight from the function. No new function, schedule or AWS service. Cost: none. Apple charges nothing for push, and the function runs no more often.

**Blocked by:** 03, 06

**Status:** ready-for-agent

- [ ] In the iPhone app, the Settings switch turns notifications on and off for this phone and shows on, off, blocked or "Unable to verify" by the existing rules
- [ ] The existing device registration tests pass unchanged, and run again with native answers over a fake of the native bridge: turned on, permission refused, a failed save undone, the server unreachable
- [ ] Device records say their kind; records from before the change still receive; a Web app on the earlier version can still register
- [ ] Delivery's tests cover both kinds: each device gets its own kind; sent when either kind delivered; one kind failing leaves the other delivered; an address Apple says is gone is forgotten; Apple's secrets unset or left as placeholder text skips iPhone-app devices only; iPhone-app devices alone still get notifications
- [ ] What is sent to Apple for each kind of notification the app has is checked in tests against what web push is sent for the same one
- [ ] Web push is unchanged: the same notifications to the same browsers
- [ ] No key, token or push address is logged
- [ ] The diagnostics row from ticket 05 is gone
- [ ] After the deploy, with the secrets set by Brandon: a task reminder reached his locked phone. Recorded under `## Comments` with the build number
- [ ] The pull request says what infrastructure changes and what it costs, as above
- [ ] `AGENTS.md` (the device record, Notifications, Secrets), `docs/architecture.html`, `docs/architecture.svg`, `docs/security.md` and the push notifications guide are up to date; `CHANGELOG.md` has its lines
- [ ] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass

## Comments
