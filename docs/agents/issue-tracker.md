# Issue tracker: Local Markdown

Issues and specs for this repo live as markdown files in `.scratch/`.

## Conventions

- One feature per directory: `.scratch/<feature-slug>/`
- The spec is `.scratch/<feature-slug>/spec.md`
- Implementation issues are one file per ticket at `.scratch/<feature-slug>/issues/<NN>-<slug>.md`, numbered from `01`, never a single combined tickets file
- Triage state is recorded as a `Status:` line near the top of each issue file (see `triage-labels.md` for the role strings)
- Comments and conversation history append to the bottom of the file under a `## Comments` heading

## In this repo

- `.scratch/` is committed to git, not ignored. Work happens in separate worktrees, so an issue file only reaches other threads once it is merged to `main`.
- Changes to `.scratch/` go on a branch and through a PR like any other change. A PR that touches only `.scratch/` and other `*.md` or `docs/` files is notes-only: merge it with `[skip-cd]` (see Deploy and operations in `AGENTS.md`).
- A finished issue gets `Status: done` (in addition to the five triage labels) and a dated line under `## Comments` naming the PR that fixed it. Tick its acceptance boxes in the fixing PR.
- `improvements.md` (the performance list, worked through with the `implement-improvements` skill) and `docs/future-improvements.md` (ideas not built yet) are not the issue tracker. Leave them as they are; don't copy their items into `.scratch/` unless asked.

## When a skill says "publish to the issue tracker"

Create a new file under `.scratch/<feature-slug>/` (creating the directory if needed).

## When a skill says "fetch the relevant ticket"

Read the file at the referenced path. The user will normally pass the path or the issue number directly.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a file with one **child** file per ticket.

- **Map**: `.scratch/<effort>/map.md` (the Notes / Decisions-so-far / Fog body).
- **Child ticket**: `.scratch/<effort>/issues/NN-<slug>.md`, numbered from `01`, with the question in the body. A `Type:` line records the ticket type (`research`/`prototype`/`grilling`/`task`); a `Status:` line records `claimed`/`resolved`.
- **Blocking**: a `Blocked by: NN, NN` line near the top. A ticket is unblocked when every file it lists is `resolved`.
- **Frontier**: scan `.scratch/<effort>/issues/` for files that are open, unblocked, and unclaimed; first by number wins.
- **Claim**: set `Status: claimed` and save before any work.
- **Resolve**: append the answer under an `## Answer` heading, set `Status: resolved`, then append a context pointer (gist + link) to the map's Decisions-so-far in `map.md`.
