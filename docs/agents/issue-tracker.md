# Local Markdown issue tracker

Publish under `.scratch/<feature-slug>/`. Create the directory if needed. Fetch by path or ticket number.

- Use `spec.md` and one `issues/NN-slug.md` per ticket, numbered from `01`.
- Put `Status:` near the top (see `triage-labels.md`). Append conversation under `## Comments`.
- In the fixing PR tick acceptance boxes, set `Status: done` and append a dated comment naming the PR.
- Commit through a branch and PR so other worktrees can pick up the files from main. The changelog rule exempts all of `.scratch/`. Only Markdown there qualifies for the deployment skip in `AGENTS.md`.
- Keep `improvements.md` (the performance list for `implement-improvements`) and `docs/future-improvements.md` separate. Copy items into the tracker only on request.

## Wayfinding

- Use `map.md` for Notes, Decisions-so-far and Fog. Each child ticket has the question in its body and `Type:` research, prototype, grilling or task.
- Put dependencies near the top as `Blocked by: NN, NN`. Choose the lowest-numbered open, unclaimed ticket with all dependencies resolved.
- Set `Status: claimed` and save before starting.
- Append the result under `## Answer`, set `Status: resolved`, then add a summary and link to Decisions-so-far in the map.
