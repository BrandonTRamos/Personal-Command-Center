# 03: Research Dossier cards and 2-column compact note grid

**Spec:** `.scratch/notes-redesign/spec.md` (sections 1 and 4, stories 7 to 9). Visual reference: `.scratch/notes-redesign/mockup.png` (Dossier card + 2-column compact cards in both phones, Legends #3 and #4).

**What to build:** Partition rendered notes into full-width **Research Dossier** cards (notes with findings or long >220-char notes) and a crisp **2-column compact grid** for short pending and scratch notes on phone (plus responsive desktop layout), so long research threads no longer bury quick notes.

- **Pure layout helpers (`src/lib/notes.ts` — zero DOM):**
  - Export `NoteLayoutItem` (`{ kind: 'dossier'; note: Note } | { kind: 'compact-row'; notes: Note[] }`), `isDossierNote(note)`, `layoutNotes(notes)`, and `shortNoteDay(iso, now)`.
  - `isDossierNote`: `true` when `Boolean(note.findings)` OR `note.text.trim().length > 220` OR `(note.text.match(/\n/g)?.length ?? 0) >= 4`; otherwise `false`.
  - `layoutNotes`: walks notes in their newest-first order, emitting `{ kind: 'dossier', note }` for dossier notes and grouping contiguous non-dossier notes into `{ kind: 'compact-row', notes }` blocks so chronological order stays exact.
  - `shortNoteDay`: concise date (`Today`, `Yesterday`, `Mon, Oct 19` via `dayLabel`, or `''` if missing) for compact scratch cards without an agent source.
- **Refined Dossier card (`.card.note-card.note-dossier` in `src/screens/Notes.tsx`, `src/index.css`):**
  - Header row (`.note-dossier-head`): bold title on left + `New findings` / `New answer` pill (`.note-new`, driven by `newResearch` kind) on right when unseen (still shown beside findings meta if untitled).
  - Prompt text clamped cleanly (4 lines when findings exist, 8 lines for long non-findings notes).
  - Findings box (`.note-findings`): `<SparkIcon size={13} />` + `{findingsMeta(note, now)}` + follow-up count (`· 1 follow-up` / `· N follow-ups` when `followUps.length > 0`) + clamped findings preview (4–5 lines) and latest follow-up preview.
  - Inline `<AskFollowUp />` stays outside `<RowOpen>` so tapping the input never opens `NoteSheet`; slim footer keeps `{noteMeta(note, now)}` and compact `Make task` button (`aria-label` preserved).
- **2-column compact cards (`.note-compact-grid` → `.card.note-mini`):**
  - Phone: `display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px;` (desktop `.notes-desktop`: responsive multi-column grid with `.note-dossier` spanning wider cleanly).
  - Each `.note-mini` wraps `<RowOpen onOpen={() => setEditing({ id: note.id })}>` (preserving clickable `<Linkify>` links and opening `NoteSheet` for editing, `Make it a task`, and `Delete`):
    - Top tag (`.note-mini-tag`): `data-tone="busy"` with `<HourglassIcon size={12} /> Researching` when `researchState(note) === 'requested'`; else `data-tone="muted"` with `<SparkIcon size={12} /> {note.source}` when agent-created; else `data-tone="muted"` with `shortNoteDay(note.createdAt, now)`.
    - Optional bold title (`.note-mini-title`, 2-line clamp) + body preview (`.note-mini-text`, 3–4 line clamp).
  - Use CSS tokens in both `:root` and `:root[data-theme='dark']` (no hard-coded colors).

**Infrastructure:** none.

**Blocked by:** 01

**Status:** done

- [x] `isDossierNote`, `layoutNotes`, and `shortNoteDay` in `src/lib/notes.ts` preserve newest-first order and partition findings/long notes vs. contiguous short notes cleanly, with unit tests in `src/lib/notes.test.ts`
- [x] Full-width `.note-dossier` cards display `New findings` / `New answer` when unseen, follow-up counts in findings meta, working inline `<AskFollowUp />`, and slim `Make task` footer (with 8s Undo intact)
- [x] Short pending and scratch notes pack into `.note-compact-grid` (2 columns on phone, responsive on desktop) with `Researching`, agent source, or short date tags, opening `NoteSheet` on tap while keeping `<Linkify>` links clickable
- [x] Checked visually in demo mode (`VITE_DEMO=1`) at 375×812, 390×844, and 1280×900 in Light & Dark themes against `.scratch/notes-redesign/mockup.png`
- [x] `AGENTS.md` (Notes section) and `CHANGELOG.md` are updated as required
- [x] `npm test`, `npm run lint`, `npm run build`, and `npm run build:iphone` pass

## Comments

- 2026-12-06: Done in PR #101 (https://github.com/BrandonTRamos/personal-command-center/pull/101), with review fixes folded in.
