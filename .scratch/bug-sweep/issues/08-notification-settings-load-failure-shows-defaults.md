# 08: Notification settings show defaults when they fail to load

**What to build:** If Settings > Notifications can't load the saved settings, it says so and offers to try again. It never shows default values as if they were the saved ones, and saving after a failed load never fails for that reason.

**How it shows up today:** Open Settings on a poor connection. Depending on how the request fails, the notification options either never appear, or appear with the defaults (brief at 7:30, new-briefing alerts off) although different values are saved. Changing one then fails to save, because the app tries to create settings that already exist.

**Why (found by reading the code):** The load takes whatever comes back and ignores errors. "Nothing came back" is treated as "no settings saved yet", which picks the defaults and makes the next save a create instead of an update. A request that throws leaves the section loading forever.

**Blocked by:** None (can start immediately).

**Parallel:** Safe alongside every other ticket in this sweep (it only touches the notification settings loader and its section in Settings). Every ticket adds a CHANGELOG line, so expect a small conflict there on merge; keep both lines.

**Status:** done

- [x] A failed load shows a short message and a Try again action, not defaults and not an endless wait
- [x] Defaults are used only when the server confirms no settings are saved
- [x] Saving works whether or not settings already exist, including after an earlier failed load
- [x] The rule for "defaults, saved values or failed" is in a pure, tested function
- [x] Demo mode is unchanged

## Comments

- 2026-11-20: Fixed in PR #41, merged to main. Every acceptance box above is ticked.
