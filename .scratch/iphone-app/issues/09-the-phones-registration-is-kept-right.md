# 09: The phone's registration is kept right

**Spec:** `.scratch/iphone-app/spec.md` ("Notifications", stories 29, 31 and 36).

**What to build:** Notifications in the iPhone app never stop without Brandon knowing, and signing out takes them off the phone. The Web app already behaves this way. This ticket gives the iPhone app the same behaviour, through the same rules, over the native bridge.

**Kept right while signed in**

- The phone's device record was removed on the server (the notify function forgets a device whose address Apple says is gone): the phone is registered again by itself when the app is next open, with no prompt, since permission is already granted
- Apple gave the phone a new push address: its record is updated. There is never a second record for the same phone
- Brandon turned notifications off for Command in the iPhone's Settings: the switch says so, and nothing claims to be on
- The server can't be asked: "Unable to verify", and the phone's registration is left as it is
- An open Settings switch follows what the app finds, as now
- Registration runs one at a time, so a phone never gets two records

**Signing out, and losing the session**

- The phone's device record is removed, without holding up the sign-out if the network is slow
- The phone stops being registered with Apple for this app
- The badge is cleared, and notifications already delivered are removed from the lock screen and Notification Centre
- The local part works when the session has already gone, as it does today
- Signing back in leaves notifications off until Brandon turns them on again, as now

A notification already on its way at sign-out may still show. That is accepted in the spec, and nothing is built to stop it.

**Infrastructure:** none.

**Blocked by:** 07

**Status:** ready-for-agent

- [ ] The native bridge can unregister the phone and remove delivered notifications
- [ ] Tests over a fake of the native bridge, using the existing registration and cleanup rules: a lost record restored; a changed address updating the one record; permission taken away; the server unreachable; two checks at once making one record; sign-out removing the record, the registration, the badge and delivered notifications; sign-out with a stalled network; cleanup after the session has gone
- [ ] The existing registration and cleanup tests pass unchanged, and the Web app's behaviour is unchanged
- [ ] The Swift compiles in the pull request's check
- [ ] Tried on Brandon's phone and recorded under `## Comments`: off and on again in Settings, then a notification; signed out with one on the lock screen, which goes; signed in again, switch off; turned on, then a notification
- [ ] `AGENTS.md`, `docs/security.md` (what signing out removes on the iPhone app) and the notes under `docs/iphone/` are up to date; `CHANGELOG.md` has its lines
- [ ] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass

## Comments
