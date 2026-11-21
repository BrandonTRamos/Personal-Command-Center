# 09: Notifications can say "on" when this device will never get one

**What to build:** "Notifications on" in Settings means this device is registered on the server and will receive pushes. If turning them on fails partway, the user is told, and the device is not left half set up. A device whose registration has gone missing on the server is registered again by itself the next time the app is open.

**How it shows up today:** Turn notifications on with a poor connection. The button stays on "Notifications off" with no message. Reopen Settings and it now says "Notifications on", but no notification ever arrives. The same happens after the server drops a device's registration (it does this when a push is rejected): the phone keeps saying on.

**Why (found by reading the code):** Turning on has two steps: the browser subscribes, then the device is saved on the server. If the second step fails, the error is only logged, and the browser subscription is left in place. The on/off state is read from the browser subscription alone, so from then on it reads as on. The once-a-minute "app is open" update notices the missing registration but only gives up; it never registers the device again.

**Blocked by:** None (can start immediately).

**Parallel:** Safe alongside every other ticket in this sweep, as long as changes stay in the notification toggle and the push module; ticket 08 changes the rest of the Notifications section in Settings. Every ticket adds a CHANGELOG line, so expect a small conflict there on merge; keep both lines.

**Status:** done

- [x] If saving the device fails while turning on, the user sees a short message and the toggle ends up off, with no browser subscription left behind
- [x] A device with a browser subscription but no registration on the server is registered again while the app is open, without the user doing anything
- [x] Turning off, sign-out cleanup and the icon badge still behave as before
- [x] The rule for "on, off, or needs registering again" is in a pure, tested function
- [x] Nothing here asks for notification permission without a tap

## Comments

- 2026-11-20: Fixed in PR #43, merged to main. Every acceptance box above is ticked.
