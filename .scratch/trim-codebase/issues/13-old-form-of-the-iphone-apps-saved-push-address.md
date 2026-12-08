# 13: Old form of the iPhone app's saved push address

**Spec:** `.scratch/trim-codebase/spec.md` (Pass 4).

**What to build:** The iPhone app reads one form of its saved push address. It keeps the phone's Apple push address on the device, at first as plain text and now together with the device's id. It still reads the plain form, and rewrites the saved value in the current form whenever it registers or is opened.

The check here is not a read of production: the value lives on Brandon's iPhone. It passes when Brandon confirms the iPhone app has been opened on a build made after the current form was introduced, since that open rewrote the value. Ask him once, on this ticket; don't guess from build dates. If he can't confirm, close the ticket with the reading kept.

If it passes, remove the reading of the plain form and its test. What a phone holding the plain form would then do must be stated in the pull request: the app treats it as having no saved address and registers again on the next open, with no prompt, as it already does when iOS clears its storage.

This is a few lines. It is its own ticket because its check is different from every other one.

**Infrastructure:** none.

**Blocked by:** None (can start immediately; needs Brandon's confirmation before any code changes)

**Status:** done

- [x] Brandon's confirmation, and its date, is under Comments
- [ ] Without it, the ticket is closed with the reading kept and the reason under Comments (not needed: Brandon confirmed)
- [x] The saved value in the current form is read as before; the existing tests for registering, a rotated address, cleared storage and sign-out pass unchanged
- [x] A saved value in the plain form is treated as no saved address, and a test says so
- [x] The built Web app is identical to a build from `main`; the built iPhone app differs only in the push address code; the backend comparison shows no difference. The pull request lists the differences
- [x] The agent instructions no longer say the saved value accepts the plain form
- [x] The changelog has a Behind the scenes line in plain words
- [x] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass

## Comments

- 2026-12-08: Brandon confirmed the iPhone app has been opened on a current build.
- 2026-12-08: Done on the trim-codebase integration branch (PR to follow).
