# 08: A tap opens what it is about, and the badge counts

**Spec:** `.scratch/iphone-app/spec.md` ("Notifications", stories 26 to 28).

**What to build:** In the iPhone app, tapping a notification lands Brandon on the screen it is about, and the number on the app icon means what it means in the Installed web app.

**Taps.** Each notification already carries where a tap goes: a briefing, a note, Orders, a House Job, or the AWS page. The existing rule turns that address into a screen. Only how the address arrives is new: from the native bridge, not the service worker.

- From a cold launch: the app opens on that screen, once. Reopening the app later doesn't open it again
- With the app already open, or in the background: it goes to that screen without reloading
- A notification that carries no known address just opens the app
- The Web app's own handling, through the service worker, is unchanged

**While the app is open**, a notification is still shown, as it is today.

**Replacing.** A newer notification about the same thing replaces the older one, by its tag.

**The badge.** Each notification carries the count of what agents added since the app was last open on this phone, and iOS shows it on the icon. Opening the app, or returning to it, clears the badge and records the time on this phone's device record, so that the next count starts from there. The count's rule doesn't change.

**Infrastructure:** none.

**Blocked by:** 07

**Status:** ready-for-agent

- [ ] Tests over a fake of the native bridge: a cold launch from a notification gives its screen once; a tap with the app open gives its screen; an unknown or missing address gives none; each of the five kinds of address reaches its screen
- [ ] The existing tests for notification targets pass unchanged
- [ ] The badge is cleared, and the phone's "last open" time recorded, on opening and on return, through the same rule the Web app uses
- [ ] The Web app's build and its behaviour on a tap are unchanged
- [ ] The Swift compiles in the pull request's check
- [ ] Tried on Brandon's phone from a build of the branch or of `main`, and recorded under `## Comments`: a tap from the lock screen with the app closed, a tap with the app open, a notification shown while the app is open, a second order update replacing the first, the badge showing a number and clearing on opening
- [ ] `AGENTS.md` and the notes under `docs/iphone/` are up to date; `CHANGELOG.md` has its lines
- [ ] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass

## Comments
