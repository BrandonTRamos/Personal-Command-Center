# 09: Prune the Tasks, Testing, App shell and Calendar reference docs

**Spec:** `.scratch/code-standards/spec.md`.

**What to build:** These reference docs hold rules, gotchas and pointers, and no longer restate the code or each other: Tasks, Testing, App shell and Calendar.

Work one file per commit. Remove a passage only for one of the three reasons in the spec (it repeats the code, it repeats another reference doc or the index, or it is no longer true), and list every removal in the pull request with its reason:

- Repeats the code: replace it with a pointer to the one place the code defines it, and keep any rule or gotcha about it.
- Repeats another doc: keep it in the file that owns it and leave a pointer in the other.
- No longer true: check it against the code first and name the place checked, then remove or correct it.

What always stays is listed under Reference docs in the spec's Implementation Decisions. When unsure whether a passage is a gotcha, keep it.

Aim for no file over about 15 KB. A file still over that after pruning is split by sub-area, and the index table gains a row for each new file; change nothing else in the index.

The pull request text is public: describe a removed passage, do not paste anything the public-repo rule forbids.

Notes-only: merge with the skip-build message (Deploy section of `AGENTS.md`). No changelog line.

**Infrastructure:** none.

**Blocked by:** 05, 06

**Status:** done

- [x] Each file is pruned in its own commit
- [x] The pull request lists every removed passage with one of the three reasons, and for "repeats" names where the fact now lives
- [x] Every statement removed or corrected as out of date names the place in the code it was checked against
- [x] No rule, gotcha, reason for a choice, hard-won number, pointer to code, or security or public-repo note was removed
- [x] The pull request gives each file's size before and after
- [x] Each file is under about 15 KB, or was split by sub-area with the index table updated, or the pull request says why it stays larger
- [x] Every pointer to these files or their sections, from the index, other docs and code comments, still finds its target
- [x] The guard from ticket 07 passes, if it has landed

## Comments

- 2026-12-20 — PR #134. Tasks, Testing, App shell and Calendar are each under 15 KB. Testing is the largest at 14,910 bytes. Each non-merge pruning commit changed one file. Some files needed follow-up commits, and some merges resolved conflicts across files.
