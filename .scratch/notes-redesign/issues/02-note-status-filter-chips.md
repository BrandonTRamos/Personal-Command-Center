# 02: Status filter chips (All, Ready, Pending, Scratch)

**Spec:** `.scratch/notes-redesign/spec.md` (sections 1 and 3, stories 5 and 6). Visual reference: `.scratch/notes-redesign/mockup.png` (filter chip strip in both phones, Legend #2).

**What to build:** Add pure status-bucket helpers in `src/lib/notes.ts` and a horizontally scrollable single-pick filter chip bar (`All`, `Ready`, `Pending`, `Scratch`) in `src/screens/Notes.tsx` so Brandon can separate active Research dossiers, Pending questions, and Scratch notes in one tap.

- **Pure filter helpers (`src/lib/notes.ts` — zero DOM):**
  - Export `NoteFilter` (`'all' | 'ready' | 'pending' | 'scratch'`), `NoteFilterChip` (`{ id: NoteFilter; label: string; count: number; highlight?: boolean }`), `noteBucket(note)`, `noteFilterChips(notes, followUps, active = 'all')`, and `matchesNoteFilter(note, filter)`.
  - `noteBucket`: `researchState(note) === 'done'` → `'ready'`, `'requested'` → `'pending'`, else `'scratch'`.
  - `noteFilterChips`: returns `[]` when `<= 1` bucket has notes and `active === 'all'` (keeps UI clean when all notes are scratch notes); otherwise returns `All <total>` followed by each bucket in `['ready', 'pending', 'scratch']` where `count > 0 || id === active` (keeping an active chip visible even if its last note is moved to Tasks or deleted). Sets `highlight: true` on `'ready'` when `newResearch(notes, followUps).length > 0`.
- **Filter strip UI (`src/screens/Notes.tsx`, `src/index.css`):**
  - Render `<div className="note-filters" role="group" aria-label="Filter notes">` directly below `.note-capture` only when `chips.length > 0`.
  - Single-line horizontally scrollable pill strip (matching `.task-filters`, `::after { inset: -6px 0; }` for ≥ 44px touch height).
  - Active chip (`aria-pressed="true"`): `var(--ink)` / `var(--on-ink)`. Highlighted inactive `Ready` chip: `color-mix(in srgb, var(--link) 12%, var(--card))` / `var(--link)` with a 6px `.note-filter-dot`.
  - Tapping the active chip or `All` resets to `'all'`.
  - If quick capture submits a note that does not match the active `filter`, automatically reset `filter` to `'all'` so the newly captured note is immediately visible.
  - When `filter !== 'all'` yields 0 notes, render `<div className="empty">No {filterLabel} notes. <button type="button" className="link" onClick={() => setFilter('all')}>Show all</button></div>`.

**Infrastructure:** none.

**Blocked by:** 01

**Status:** done

- [x] `noteBucket`, `noteFilterChips`, and `matchesNoteFilter` in `src/lib/notes.ts` handle empty/single-bucket lists, unseen `Ready` highlight, and keeping an emptied active chip visible, with unit tests in `src/lib/notes.test.ts`
- [x] `.note-filters` renders `All`, `Ready`, `Pending`, and `Scratch` with live counts, hides automatically when all notes sit in one bucket, and toggles back to `All` on re-tap
- [x] Quick-capturing a note outside the active filter resets the filter to `All` so the new note appears immediately
- [x] Emptying an active filtered bucket (via `Make task` or delete) keeps the active chip visible and shows an empty state with a working `Show all` button
- [x] Checked visually in demo mode (`VITE_DEMO=1`) at 375×812, 390×844, and 1280×900 in Light & Dark themes against `.scratch/notes-redesign/mockup.png`
- [x] `AGENTS.md` (Notes section) and `CHANGELOG.md` are updated as required
- [x] `npm test`, `npm run lint`, `npm run build`, and `npm run build:iphone` pass

## Comments

- 2026-12-06: Done in PR #101 (https://github.com/BrandonTRamos/personal-command-center/pull/101), with review fixes folded in.
