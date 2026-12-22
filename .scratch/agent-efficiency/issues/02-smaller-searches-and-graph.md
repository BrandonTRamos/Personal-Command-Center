# 02: Smaller searches and code graph

Spec: `.scratch/agent-efficiency/spec.md`

**What to build:** Ordinary searches and code graph questions return code and current docs, not finished specs, mockups or the lockfile. Those files can still be searched on request.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] An ignore file for `ripgrep` covers feature specs and their evidence, mockups and the lockfile
- [x] Graphify's own ignore file leaves out feature specs and mockups. Reference docs, the glossary and decision records stay in
- [x] After a graph rebuild, no node comes from a feature spec or a mockup. The pull request gives the node count before and after
- [x] `ripgrep` is installed on Brandon's computer. If that needs a password, ask for it through the private card, never in chat
- [x] The Graphify setup script reports when `ripgrep` is missing
- [x] `graphify callers` no longer prints the warning that its text cross-check was skipped
- [x] `AGENTS.md` says in one line to search with `rg`, that `grep` and `git grep` don't skip these files, and how to include ignored files. It stays within its size limit
- [x] A search for one common feature word is compared before and after, and the sizes are in the pull request
- [x] The changelog has a "Behind the scenes" line, and the testing and deploy reference docs match the change where they mention it

## Comments

- 2026-12-22: Done in PR #142.
