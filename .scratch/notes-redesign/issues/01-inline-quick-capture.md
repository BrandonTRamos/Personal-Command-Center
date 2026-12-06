# 01: Inline quick-capture bar with 1-tap Research toggle and live header summary

**Spec:** `.scratch/notes-redesign/spec.md` (sections 1 and 2, stories 1 to 4). Visual reference: `.scratch/notes-redesign/mockup.png` (Light idle capture bar, Dark active capture bar with Research ON + Add, Legend #1; original concept `.scratch/notes-redesign/concept.png`).

**What to build:** Add an inline quick-capture form directly under the Notes header (`src/screens/Notes.tsx`) with a 1-tap `✦ Research` toggle so Brandon can capture a scratch note or request agent research without opening `NoteSheet`, and upgrade the header subtitle to surface ready/pending research counts.

- **Pure helper (`src/lib/notes.ts` — zero DOM):**
  - Export `notesSummary(notes: Note[], followUps: NoteFollowUp[]): string`: returns base `"N note(s)"`, appending `" · N research ready"` (or `" · 1 answer ready"` when the single unseen item from `newResearch` is an `'answer'`), else `" · N researching"` when pending research exists (`researchState(n) === 'requested'`), else base alone.
- **Inline quick-capture bar (`src/screens/Notes.tsx`, `src/index.css`):**
  - Render `<form className="note-capture" onSubmit={submitCapture}>` directly below `<header>` on both phone and desktop (above the list/empty state).
  - Contains:
    1. `<input className="note-capture-input" type="text" placeholder="Jot a note or question…" aria-label="Quick capture note" maxLength={NOTE_TEXT_MAX} enterKeyHint="done" />`
    2. `<button type="button" className="note-capture-research" aria-pressed={draftResearch} onClick={...}><SparkIcon size={13} />Research</button>` (`var(--chip)` / `var(--text-2)` when off; `color-mix(in srgb, var(--link) 12%, var(--card))` / `var(--link)` when `aria-pressed="true"`; ≥ 44px touch height via `::after` expansion).
    3. Conditional `<button type="submit" className="note-capture-add">Add</button>` shown once `draft.trim().length > 0` (`var(--ink)` / `var(--on-ink)`).
  - On submit (Enter or tapping `Add`): validate with `checkNote({ text: draft })`, call `api.add({ text: checked.text, research: draftResearch })`, clear `draft`, and reset `draftResearch` to `false`.
  - Keep the existing `+` button in `.screen-top-actions` opening `NoteSheet` empty for titled/multi-paragraph notes, and keep `< More` back nav + 5-tab bar untouched.

**Infrastructure:** none.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] `notesSummary` in `src/lib/notes.ts` handles 0/1/N notes, unseen findings, unseen single answer, and pending researching counts, with unit tests in `src/lib/notes.test.ts`
- [x] `Notes.tsx` header subtitle renders `notesSummary(api.notes, api.followUps)` when `api.ready`
- [x] `.note-capture` renders directly under the header on phone and desktop with `"Jot a note or question…"`, 1-tap `✦ Research` (`aria-pressed`), and conditional `Add` button
- [x] Submitting via Enter or `Add` creates the note via `api.add` with the selected `research` flag, clears input, and resets the toggle; `+` still opens `NoteSheet`
- [x] Checked visually in demo mode (`VITE_DEMO=1`) at 375×812, 390×844, and 1280×900 in Light & Dark themes against `.scratch/notes-redesign/mockup.png`
- [x] `AGENTS.md` (Notes section) and `CHANGELOG.md` are updated as required
- [x] `npm test`, `npm run lint`, `npm run build`, and `npm run build:iphone` pass

## Comments

- 2026-12-06: Done in PR #101 (https://github.com/BrandonTRamos/personal-command-center/pull/101), with review fixes folded in.
