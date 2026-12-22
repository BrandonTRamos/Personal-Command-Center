# 03: Output cap trial

Spec: `.scratch/agent-efficiency/spec.md`

**What to build:** Very large shell output in Claude sessions on this repo is cut to a preview, with the full text of a successful command still readable from a file. After a week it is measured, then kept or removed.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [x] In a new session, a command that succeeds with about 20,000 characters of output shows a preview and the path of the full output. The documentation doesn't say whether a project's settings file can set this, so confirm it first
- [ ] If it doesn't take effect, the setting is left out, Brandon is told, and the ticket closes with that result (doesn't apply: it takes effect)
- [x] If it does, the checked-in Claude settings lower the inline limit to 12,000 characters
- [ ] At least seven days after the merge, the same figures as in the spec are measured: tool output per session, the share from results over 10,000 characters, and repeat reads
- [ ] The setting stays only if total output per session fell. Otherwise it is removed
- [ ] The totals and the decision are under `## Comments` here. Only totals are written down: session records stay on Brandon's computer
- [x] The changelog has a "Behind the scenes" line, and the testing and deploy reference docs match the change where they mention it. The ticket stays open until the measurement is done

## Comments

**2026-12-22: it works from the project's settings file.** Claude Code 2.1.355, two new headless sessions, one command with 20,020 characters of output.

- With `"bashOutputMaxChars": 12000` in `.claude/settings.json`, Claude received 2,280 characters: a 2 KB preview and the path of the full output.
- The environment variable `BASH_MAX_OUTPUT_LENGTH` in the same file gave the same result. The CLI describes `bashOutputMaxChars` as the setting for this and says it replaces the variable, so that one is used.
- Control, from existing sessions without either: every successful shell result of 12,000 to 30,000 characters arrived whole, and previews began only above 30,000. The new sessions ran on Haiku and the existing ones on Opus and Fable.

**Before the trial.** The spec has no figure for output per session or repeat reads, so these were taken with `measure-tool-output.py` for sessions started 2026-12-20 and 2026-12-21:

| Figure | Before |
| --- | --- |
| Sessions | 38 |
| Tool output per session | mean 187,732, median 169,497 characters |
| Share from results over 10,000 characters | 72% (260 calls) |
| Repeat reads of a file in one session | 14 (0.4 per session) |
| Results cut to a preview | 51 |
| Calls that went back to a saved full output | 21 |

The script's counting isn't the spec's (40 sessions, 75%, 479 calls, over three days), so compare the script with itself. 2026-12-22 is left out because it was unfinished and holds the test sessions.

**How to measure**, at least seven days after the merge, on Brandon's computer:

1. Run `python3 .scratch/agent-efficiency/measure-tool-output.py <day after the merge> <last full day>`. It prints totals only.
2. Compare with the table. Keep the setting only if mean output per session fell. Check the median too, since a few long sessions can move the mean. A rise in repeat reads or trips back to saved outputs means the preview is costing extra calls.
3. The other tickets in this spec also cut output, so a fall may not be the cap's doing. Say so with the decision.
4. Write the new totals and the decision here. If total output didn't fall, remove `bashOutputMaxChars` from `.claude/settings.json` and add a changelog line. Then tick the last boxes and close the ticket.

**2026-12-22:** the setting ships in PR #142. This ticket stays open until the measurement above is done, at least seven days after that merge.
