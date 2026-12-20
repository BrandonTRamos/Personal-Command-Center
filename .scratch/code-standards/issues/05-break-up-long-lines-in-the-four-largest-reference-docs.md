# 05: Break up long lines in the four largest reference docs

**Spec:** `.scratch/code-standards/spec.md`.

**What to build:** A search hit or a partial read in these reference docs returns one rule, not a wall of text: Net worth, House, Tasks and Testing.

Change no words. A paragraph or bullet that holds several rules becomes several bullets or a short sub-section, one rule each. Do not hard-wrap at a column: a line must still hold a whole rule. The only allowed differences are whitespace, list markers and new sub-headings.

Prove it with a throwaway script that compares each file before and after with whitespace, list markers and added sub-headings removed. Quote its output in the pull request; do not commit it. List the sub-headings added, since those are the only new words.

Remove, correct or reword nothing here, even text that looks out of date: that is the pruning tickets' work.

Notes-only: merge with the skip-build message (Deploy section of `AGENTS.md`). No changelog line.

**Infrastructure:** none.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] No line in these files is over 600 characters, or the pull request names each one that is and why (a table row, a long link)
- [x] The comparison script reports no difference for any of these files, and its output is in the pull request
- [x] The pull request lists every sub-heading added
- [x] A pointer from another doc or from the index to a section of these files still finds it
- [x] The pull request changes only these files

## Comments

- 2026-12-20 — Fixed in PR #132 (`4662854`, [skip-cd]) alongside ticket 06. The combined PR changed only the 18 reference guides. All four guides in this ticket passed the text and rendered comparisons. The 37 new headings preserved existing section links. The longest line was 581 characters.
