# 06: One failed settings read sends pushes with the default settings

**What to build:** The push sender never guesses the notification settings. If it can't read them, that run sends nothing and records nothing as sent, and the next run tries again. Defaults are used only when the settings have really never been saved. Spec: `../spec.md`, item 6.

**How it shows up today:** With the morning brief off, or set for 9:00, a single failed read of the settings row during a run around 7:30 sends the brief then. That brief is recorded as sent, so the 9:00 one never goes out that day. Event reminders that are turned off go out the same way.

**Why (found by reading the code, not yet run):** A read that fails comes back with no row and a list of errors. The sender looks only at "no row" and takes that to mean the settings were never saved, so it uses the defaults (brief on at 7:30, event reminders on).

**Decisions already made (see the spec):**
- The sender uses the same rule the Settings screen already uses when loading the row: saved values, defaults only on a clean answer with no row, otherwise a failure. One shared rule, not two copies.
- On a failure the run ends before anything is planned, sent or recorded, and is reported as a failed run. The brief's catch-up window and the reminder windows cover the gap.
- No change to the settings model, the schedule or permissions.

**Blocked by:** None (can start immediately).

**Parallel:** Safe alongside every other ticket in this sweep. Every ticket adds a CHANGELOG line; keep both lines.

**Status:** done

- [x] A test reproduces it first: a read answered with errors ends up planned with the defaults; it fails before the fix
- [x] A clean answer with no row gives the defaults
- [x] A saved row gives its values, with defaults for the newer fields missing on older rows
- [x] A read answered with errors, or with no answer, gives a failure: nothing is planned, sent or recorded as sent
- [x] A run that fails this way is reported as failed, so it shows in the function's logs
- [x] A brief due at its chosen time still goes out on a later run the same day after an earlier failed read
- [x] The Settings screen's own loading behaviour ("Couldn't load… Try again") is unchanged
- [x] `CHANGELOG.md` has a Fixed line; `AGENTS.md` (Notifications) is updated
- [x] `npm test`, `npm run lint` and `npm run build` pass

## Comments

- 2026-11-24: Fixed in PR #60 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/60).
