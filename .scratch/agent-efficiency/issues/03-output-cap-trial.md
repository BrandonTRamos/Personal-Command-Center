# 03: Output cap trial

Spec: `.scratch/agent-efficiency/spec.md`

**What to build:** Very large shell output in Claude sessions on this repo is cut to a preview, with the full text of a successful command still readable from a file. After a week it is measured, then kept or removed.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] In a new session, a command that succeeds with about 20,000 characters of output shows a preview and the path of the full output. The documentation doesn't say whether a project's settings file can set this, so confirm it first
- [ ] If it doesn't take effect, the setting is left out, Brandon is told, and the ticket closes with that result
- [ ] If it does, the checked-in Claude settings lower the inline limit to 12,000 characters
- [ ] At least seven days after the merge, the same figures as in the spec are measured: tool output per session, the share from results over 10,000 characters, and repeat reads
- [ ] The setting stays only if total output per session fell. Otherwise it is removed
- [ ] The totals and the decision are under `## Comments` here. Only totals are written down: session records stay on Brandon's computer
- [ ] The changelog has a "Behind the scenes" line, and the testing and deploy reference docs match the change where they mention it. The ticket stays open until the measurement is done
