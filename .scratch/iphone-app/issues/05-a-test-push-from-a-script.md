# 05: A test push from a script

**Spec:** `.scratch/iphone-app/spec.md` ("Seams", "Notifications", "Order of work" step 3).

**What to build:** A spike. One notification, sent by hand from Brandon's machine, can reach the iPhone app, so that ticket 06 can try Apple push on his phone before the notify function is touched.

**On the phone**, a first cut of the native notifications code, our own Swift, reached only through the **native bridge**. This ticket starts the bridge with its first part. The part can:

- Ask for permission to notify, and say what the answer was
- Give the phone's Apple push address
- Say which notification the app was opened from, on a cold launch and when it was already open, as the address a tap goes to
- Set and clear the number on the app icon

A plain diagnostics row in Settings, in the iPhone app only, uses it: a button to ask for permission, the phone's address with Copy, the last tap's address, and whether the browser cache that saved briefings use exists inside the shell. It is there for the gate. Ticket 07 removes it.

**On Brandon's machine**, a script sends one notification straight to Apple. It asks for the phone's address, where Apple's push key is kept, and the IDs that go with it. It takes a title, a body, a tap address, a tag and a badge number. It saves nothing and prints no key. Nothing Apple-related is committed.

The rule that builds what is sent to Apple (the notification, its tag, its expiry, its badge) is written here as a pure rule with tests, and the script uses it. Ticket 07's sender reuses it. Apple limits the tag to 64 bytes: check today's tags against that, and if any can be longer, shorten them the same way every time, so that a newer notification still replaces the older one.

Brandon makes Apple's push key in the portal. Its file can be downloaded only once. The steps, and how to renew or replace it, go in the push notifications guide.

Follow TinCan's notes on adding a Swift plugin and adding to the native bridge. No npm plugin goes into the signed build.

**Infrastructure:** none in AWS. One push key in Apple's developer account, kept by Brandon. Cost: none.

**Blocked by:** 04

**Status:** ready-for-agent

- [ ] The native bridge exists as one interface with a notifications part, and nothing else in the app touches native code
- [ ] The diagnostics row shows in the iPhone app only, and the Web app's build is unchanged
- [ ] The rule for what is sent to Apple has tests: title, body, tap address, tag, badge, a 15-minute expiry, and a tag longer than Apple allows
- [ ] The script sends a notification to an address given to it, reports what Apple answered in plain words (accepted, address gone, key refused), and leaves nothing behind
- [ ] No token, key or push address is written to a log or committed, and the tests check that the rule's output carries none it wasn't given
- [ ] The Swift compiles in the pull request's check
- [ ] The push notifications guide says how the key is made, where Brandon keeps it, and how to replace it
- [ ] The notes under `docs/iphone/` say what was found: which of Apple's push services a TestFlight build uses, and anything about tags, badges or taps that the docs didn't say
- [ ] `AGENTS.md` describes the native bridge; `CHANGELOG.md` has a line under Behind the scenes
- [ ] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass

## Comments
