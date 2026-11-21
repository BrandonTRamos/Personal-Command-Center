# 05: Common repeat wording gives agents "Internal error"

**What to build:** A repeat rule typed in English that can't be understood always gets the readable message ("Couldn't understand … Try 'every 2 weeks on Monday' …"), for agents using `add_task` and in the app's repeat picker. Where the wording is common and unambiguous ("weekly", "every other week"), accept it.

**How it shows up today:** An agent calling `add_task` with `repeat: "weekly"`, `"every other week"` or `"every fortnight"` gets back only "Internal error", with nothing to correct, and the task isn't added. In the app the same text shows the vague "This rule can't be used."

**Why (confirmed by running the parser):** Some unreadable phrases come back from the rule parser as "no rule", which is handled, but others make it throw its own error ("Unexpected end", "Unknown symbol", "expected every but found week(s)"). That error isn't turned into the app's repeat error, so the MCP tool reports it as an internal failure.

**Blocked by:** None (can start immediately).

**Parallel:** Safe alongside every other ticket in this sweep (it only touches repeat-rule parsing and the MCP tool's tests). Every ticket adds a CHANGELOG line, so expect a small conflict there on merge; keep both lines.

**Status:** done

- [x] Tests first: "weekly", "every other week" and "every fortnight" through the rule parser and through `add_task`; they fail before the fix
- [x] No English phrase makes `add_task` answer "Internal error"; unreadable ones get the readable repeat message
- [x] "weekly", "daily", "monthly", "yearly" and "every other week/day/month" are accepted and saved as the matching rule
- [x] The app's repeat picker shows the same readable message for unreadable text
- [x] Rules that work today ("every 2 weeks on Monday", RRULE text) still produce the same stored rule

## Comments

- 2026-11-20: Fixed in PR #37, merged to main. Every acceptance box above is ticked.
