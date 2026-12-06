# Notes screen improvements

**Status:** draft

## Visual Reference

Implementing agents should inspect both screenshots below before changing UI code.

### Authoritative Visual Target (Light & Dark + Capture & Layout States)

![Notes redesign visual reference (Light and Dark themes)](./mockup.png)

### Original Concept Screenshot

![Original Notes improvement concept](./concept.png)

> **Notes for implementing agents:**
> - **`./mockup.png` is the authoritative visual target** for layout, spacing, Light/Dark theme tokens, and component states (inline quick-capture bar with Research toggle, status filter chips, full-width Research Dossier cards, and 2-column compact cards for short notes).
> - Two intentional repository invariants where `./mockup.png` supersedes `./concept.png`:
>   1. **Phone navigation uses the shipped 5-tab `TabBar` (`Today | Calendar | Tasks | Briefings | More`) with `< More` back nav:** Notes lives under `More` (`more-and-tabbar-redesign`, already merged to `main`). Keep `onBack` (`< More`) at top-left on phone and leave `TabBar` untouched.
>   2. **Shared phone + desktop component:** `src/screens/Notes.tsx` serves both phone (`desktop={false}`) and desktop (`desktop={true}` via `.notes-desktop`). Every improvement must render cleanly at 375–390px phone widths and 1280px desktop layout in Light and Dark themes.

## Problem Statement

The Notes screen (`src/screens/Notes.tsx`) already handles personal notes, agent-posted notes, agent research requests, follow-up threads, and 1-tap `Make it a task` cleanly, but three daily frictions slow down capture and scanning on phones:

1. **Capturing a quick note or research question requires opening a modal sheet.** Tapping `+`, focusing the text box, optionally toggling the Research switch, and tapping Save adds unnecessary steps for jotting a one-line reminder or firing off a quick research question to an agent.
2. **Active research threads are mixed into one undifferentiated vertical stack with scratch notes.** Finding notes whose research is `Ready`, checking which questions are still `Pending`, or scanning quick `Scratch` notes requires scrolling through every note.
3. **Long research dossiers bury short notes.** Every note—whether a 1-line scratch note or a full multi-paragraph research thread with follow-ups and an Ask box—currently occupies a full-width card with a tall footer, pushing short pending and scratch notes far below the fold.

## Solution

Speed up capture and improve scannability on `src/screens/Notes.tsx` without changing the data model, Amplify backend, MCP tools (`add_note`, `get_research_requests`, `post_research`), `NoteSheet`, `AddTaskSheet`, or bottom `TabBar`:

- **Inline quick-capture bar with 1-tap Research toggle:** Add a sleek inline input (`"Jot a note or question…"`) right below the header with a 1-tap `✦ Research` toggle pill (`aria-pressed`) and an `Add` button (also submitting on Enter). Keep header `+` for opening full `NoteSheet` when adding a title or longer text.
- **Status filter chips (`All`, `Ready`, `Pending`, `Scratch`) + richer header summary:** Upgrade the header summary to surface unseen research (`"5 notes · 1 research ready"` / `"5 notes · 1 researching"`) and add a single-pick status chip strip separating Research Ready, Pending, and Scratch notes (hidden automatically when all notes sit in one bucket).
- **Research Dossiers vs. 2-column compact cards:** Render notes with research findings (and long >220-character notes) as full-width **Dossier** cards (findings box, follow-up count, inline Ask strip, slim `Make task` footer) while packing contiguous short pending and scratch notes into a crisp **2-column compact grid** on phone (tapping any compact card opens `NoteSheet` for editing, `Make it a task`, or Delete).

## User Stories

### Inline Quick-Capture

1. As Brandon, I want an inline `"Jot a note or question…"` bar right under the Notes header with a 1-tap `✦ Research` toggle, so that I can capture a scratch note or request agent research in seconds without opening a sheet.
2. As Brandon, I want pressing Enter or tapping `Add` to save immediately via `api.add`, clear the input, reset the Research toggle off, and automatically switch back to `All` if an active filter chip would hide the note I just captured.
3. As Brandon, I want the header `+` button to keep opening `NoteSheet` whenever I want to write a note with an explicit title or longer multi-paragraph body.

### Header Summary & Status Filter Chips

4. As Brandon, I want the Notes header subtitle to tell me at a glance if research is ready (`5 notes · 1 research ready`) or waiting (`5 notes · 1 researching`).
5. As Brandon, I want horizontally scrollable single-pick filter chips (`All`, `Ready` with dot when unseen, `Pending`, `Scratch`) with live counts, so that I can jump straight to finished research or quick scratch notes.
6. As Brandon, I want the chip strip to stay hidden whenever all notes belong to a single bucket (e.g. only scratch notes), and if the last note in an active filtered bucket is moved to Tasks or deleted, to keep the active chip visible with a clear empty message and a one-tap `Show all` button.

### Research Dossiers & 2-Column Compact Cards

7. As Brandon, I want notes with research findings (or long >220-char notes) to render full-width as refined Dossier cards with a `New findings` / `New answer` pill when unseen, a findings summary showing the agent, time, and follow-up count, an inline `Ask` follow-up strip, and a slim `Make task` footer.
8. As Brandon, I want short pending and scratch notes to pack into a 2-column compact grid on phone—showing a clean status/source pill (`⏳ Researching`, `✦ Inbox agent`, or short date), title, and 3-line preview—so that long research dossiers don't bury everything else.
9. As Brandon, I want tapping any compact card to open `NoteSheet` (with full text, links, `Make it a task`, and `Delete`), while keeping clickable links working inside cards via `<RowOpen>` + `<Linkify>`.

## Implementation Decisions

### 1. Pure Helpers (`src/lib/notes.ts` — zero DOM / zero AWS imports)

Reference: header summary, filter chips, and Dossier vs. 2-column grouping in `./mockup.png`.

Add the following pure exports to `src/lib/notes.ts` (preserving every existing export and MCP compatibility):

```ts
export type NoteFilter = 'all' | 'ready' | 'pending' | 'scratch'

export type NoteFilterChip = {
  id: NoteFilter
  label: string
  count: number
  /** True on Ready when at least one note has unseen findings or follow-up answers. */
  highlight?: boolean
}

export type NoteLayoutItem =
  | { kind: 'dossier'; note: Note }
  | { kind: 'compact-row'; notes: Note[] }
```

- **`noteBucket(note: Pick<Note, 'research' | 'findings'>): Exclude<NoteFilter, 'all'>`:**
  - `researchState(note) === 'done'` → `'ready'`
  - `researchState(note) === 'requested'` → `'pending'`
  - else → `'scratch'`
- **`notesSummary(notes: Note[], followUps: NoteFollowUp[]): string`:**
  - Base: `${notes.length} ${notes.length === 1 ? 'note' : 'notes'}`
  - Unseen count from `newResearch(notes, followUps).length`.
  - Pending count from `notes.filter((n) => researchState(n) === 'requested').length`.
  - If `unseen > 0`: `` `${base} · ${unseen} research ready` `` (or when `unseen === 1 && research[0].kind === 'answer'`, `'1 answer ready'` / `'1 research ready'` — keep `'1 research ready'` or match `newResearchLabel` cleanly: let's use `${unseen} research ready` when findings or multiple, and `1 answer ready` when the single unseen item is an answer!).
  - Else if `pending > 0`: `` `${base} · ${pending} researching` ``.
  - Else: `base`.
- **`noteFilterChips(notes: Note[], followUps: NoteFollowUp[], active: NoteFilter = 'all'): NoteFilterChip[]`:**
  - Counts notes in `ready`, `pending`, `scratch`.
  - Counts how many distinct buckets have `count > 0`. If `nonEmptyBuckets <= 1 && active === 'all'`, returns `[]` (hides strip when everything is in one bucket).
  - Otherwise returns `{ id: 'all', label: 'All', count: notes.length }`, followed by any bucket in order `['ready', 'pending', 'scratch']` whose `count > 0 || id === active` (keeping an active chip visible even if its last note was just moved to Tasks or deleted!).
  - Sets `highlight: true` on `'ready'` when `newResearch(notes, followUps).length > 0`.
- **`matchesNoteFilter(note: Pick<Note, 'research' | 'findings'>, filter: NoteFilter): boolean`:**
  - `filter === 'all' || noteBucket(note) === filter`.
- **`isDossierNote(note: Pick<Note, 'findings' | 'text'>): boolean`:**
  - Returns `true` when `Boolean(note.findings)` OR `note.text.trim().length > 220` OR `(note.text.match(/\n/g)?.length ?? 0) >= 4`.
  - Otherwise returns `false` (eligible for compact 2-column grid).
- **`layoutNotes(notes: Note[]): NoteLayoutItem[]`:**
  - Walks `notes` in their existing newest-first order.
  - Emits `{ kind: 'dossier', note }` for each dossier note and groups consecutive non-dossier notes into a single `{ kind: 'compact-row', notes: [...] }` block so CSS `grid-template-columns: repeat(2, minmax(0, 1fr))` packs them cleanly in 2 columns without disturbing chronological order.
- **`shortNoteDay(iso: string | undefined, now: Date): string`:**
  - Concise date label for compact scratch cards without an agent source (`'Today'`, `'Yesterday'`, `'Mon, Oct 19'` via existing `dayLabel` from `./briefings`, or `''` if `iso` is missing).

### 2. Inline Quick-Capture Bar (`src/screens/Notes.tsx`, `src/index.css`)

Reference: `.capture` bar in Light (idle) and Dark (typing + Research ON + Add) and Legend #1 in `./mockup.png`.

- Render `<form className="note-capture" onSubmit={submitCapture}>` directly below the header (above the filter chips and note list) on both phone and desktop.
- Contains:
  1. `<input className="note-capture-input" type="text" placeholder="Jot a note or question…" aria-label="Quick capture note" maxLength={NOTE_TEXT_MAX} enterKeyHint="done" value={draft} onChange={...} />`
  2. `<button type="button" className="note-capture-research" aria-pressed={draftResearch} onClick={() => setDraftResearch((v) => !v)}><SparkIcon size={13} />Research</button>` (styled with `var(--chip)` / `var(--text-2)` when off, `color-mix(in srgb, var(--link) 12%, var(--card))` / `var(--link)` when `aria-pressed="true"`, min touch height ≥ 44px via `::after` expansion).
  3. When `draft.trim().length > 0`, show `<button type="submit" className="note-capture-add">Add</button>` (`background: var(--ink); color: var(--on-ink)`).
- On submit (`submitCapture`):
  - Validate with existing `checkNote({ text: draft })`. If `!checked.ok`, return early.
  - Call `api.add({ text: checked.text, research: draftResearch })`.
  - Clear `draft` (`''`) and reset `draftResearch` (`false`).
  - If `filter !== 'all'` and `!matchesNoteFilter({ research: draftResearch }, filter)`, reset `filter` to `'all'` so the newly added note is immediately visible.
- Keep the existing `+` button in `.screen-top-actions` opening `NoteSheet` empty (`setEditing({ id: null })`).

### 3. Status Filter Chips (`src/screens/Notes.tsx`, `src/index.css`)

Reference: `.filters` strip in both phones and Legend #2 in `./mockup.png`.

- Compute `chips = noteFilterChips(api.notes, api.followUps, filter)`.
- Render `<div className="note-filters" role="group" aria-label="Filter notes">` only when `chips.length > 0`.
- Single-line horizontally scrollable pill strip (`display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; -webkit-overflow-scrolling: touch;`, matching Tasks' `.task-filters`), with `::after { inset: -6px 0; }` for ≥ 44px touch height.
- Active chip (`aria-pressed={filter === chip.id}`): `background: var(--ink); color: var(--on-ink); border-color: transparent;`.
- Highlighted `Ready` chip when inactive (`chip.highlight && filter !== chip.id`): `background: color-mix(in srgb, var(--link) 12%, var(--card)); color: var(--link); border-color: transparent;` with a leading 6px dot (`.note-filter-dot`).
- Tapping the active chip or `'all'` sets `filter` back to `'all'`.
- Empty filtered state: when `filter !== 'all' && visible.length === 0`, show `<div className="empty">No {filterLabel} notes. <button type="button" className="link" onClick={() => setFilter('all')}>Show all</button></div>`.

### 4. Research Dossier Cards & 2-Column Compact Grid (`src/screens/Notes.tsx`, `src/components/NoteFollowUps.tsx`, `src/index.css`)

Reference: Dossier card + 2-column compact cards in both phones and Legend #3 in `./mockup.png`.

- Compute `visible = api.notes.filter((n) => matchesNoteFilter(n, filter))` and `blocks = layoutNotes(visible)`.
- Also map unseen research kind by note ID (`unseenById = new Map(research.map((r) => [r.note.id, r.kind]))`) so a Dossier badge can say `New findings` or `New answer` accurately!
- **Full-width Dossier Card (`.card.note-card.note-dossier`):**
  - Header row (`.note-dossier-head`): `{note.title && <h2 className="note-title">{note.title}</h2>}` on left + `{unseenKind && <span className="note-new">{unseenKind === 'answer' ? 'New answer' : 'New findings'}</span>}` on right (if a note has no title and is unseen, still display the `New findings` / `New answer` pill cleanly beside the findings header).
  - Prompt text (`.note-text`, clamped to 4 lines on dossier cards with findings, 8 lines on long non-findings notes).
  - Findings box (`.note-findings`): shows `<SparkIcon size={13} />` + `{findingsMeta(note, now)}` + `{followUps.length > 0 && \` · \${followUps.length} \${followUps.length === 1 ? 'follow-up' : 'follow-ups'}\`}` and clamped findings text (4–5 lines), plus latest follow-up preview if present (unchanged `FollowUpThread` behavior).
  - Compact inline `<AskFollowUp />` strip (outside `<RowOpen>` so tapping the input never opens `NoteSheet`; tighten button styling cleanly inside `.note-card .note-ask` while keeping ≥ 44px touch height).
  - Slim footer (`.note-foot`): `{noteMeta(note, now)}` on left + `<button className="note-task-btn">Make task</button>` (`aria-label={\`Make “\${noteLabel(note)}” a task\`}`) on right.
- **2-Column Compact Cards (`.note-compact-grid` → `.card.note-mini`):**
  - On phone: `.note-compact-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }`.
  - On desktop (`.notes-desktop`): keep a clean multi-column grid where `.note-dossier` cards span 2 columns (`grid-column: span 2;` on wide viewports) and `.note-mini` cards fill 1 column (`minmax(240px, 1fr)`), or render `.note-compact-grid` as `repeat(auto-fill, minmax(220px, 1fr))` so desktop never creates awkward single-card gaps!
  - Each `.note-mini` wraps `<RowOpen onOpen={() => setEditing({ id: note.id })}>`:
    - Top tag (`.note-mini-tag`):
      - If `researchState(note) === 'requested'`: `data-tone="busy"` with `<HourglassIcon size={12} /> Researching`.
      - Else if `note.source`: `data-tone="muted"` with `<SparkIcon size={12} /> {note.source}`.
      - Else: `data-tone="muted"` with `{shortNoteDay(note.createdAt, now)}`.
    - Title (`.note-mini-title`, 14px bold, 2-line clamp) when `note.title` exists.
    - Body preview (`.note-mini-text`, 12.5px `var(--text-2)`, 3-line clamp when title exists, 4-line clamp when untitled) via `<Linkify text={note.text} />`.
    - Minimum card height `116px` with comfortable padding (`12px`), active press feedback (`:has(.row-open:active)`), and full keyboard focus ring.

### 5. Web, iPhone & Desktop Parity

- No `import.meta.env.MODE` checks needed: `src/screens/Notes.tsx` is shared across Web PWA, iPhone Capacitor build, and Desktop (`desktop={true}`).
- Keep `src/lib/notes.ts` 100% pure (zero DOM or AWS imports) so MCP tools (`add_note`, `get_research_requests`, `post_research`) stay unaffected.
- Use CSS tokens in `src/index.css` (`:root` and `:root[data-theme='dark']`); zero hard-coded colors.

## Testing Decisions

### Unit tests (Vitest, pure logic)

1. **`src/lib/notes.test.ts`:**
   - `noteBucket`: maps findings → `'ready'`, `research: true` without findings → `'pending'`, plain note → `'scratch'`.
   - `notesSummary`: 0 notes, 1 note, multiple notes, unseen findings (`5 notes · 1 research ready`), unseen single answer (`5 notes · 1 answer ready`), pending without unseen (`5 notes · 2 researching`).
   - `noteFilterChips`: returns `[]` when all notes are in one bucket and `active === 'all'`; returns `All` + non-zero buckets with `Ready` `highlight: true` when unseen exists; keeps an active empty bucket chip visible so it can still be cleared.
   - `matchesNoteFilter`: matches `'all'`, `'ready'`, `'pending'`, `'scratch'`.
   - `isDossierNote` & `layoutNotes`: treats findings notes and long (>220 chars or ≥4 newlines) notes as `'dossier'`; groups consecutive short pending/scratch notes into `'compact-row'` while preserving exact newest-first order when dossiers sit between short notes.
   - `shortNoteDay`: Today, Yesterday, earlier date, undefined.

### UI & Visual verification

- Run `npm test`, `npm run lint`, `npm run build`, and `npm run build:iphone`.
- Visual check in demo mode (`VITE_DEMO=1 npm run dev`) at **375×812**, **390×844**, and **1280×900** in **both Light and Dark themes**, comparing directly against `./mockup.png`:
  - Verify phone `< More` back nav and 5-tab bar (`More` active) remain intact.
  - Verify inline quick capture adds both scratch notes and `✦ Research` notes via Enter and via `Add`, clears input, resets toggle, and switches filter back to `All` when needed.
  - Verify status filter chips filter correctly, hide when all notes are in one bucket, and show `Show all` if the active filtered bucket empties.
  - Verify Research Dossier cards render full-width (with `New findings`/`New answer`, follow-up count, inline Ask, `Make task` + 8s Undo) while short pending/scratch notes pack cleanly into 2 columns on phone and open `NoteSheet` on tap.

## Build Order

Three vertical issues under `issues/`, each independently deployable and verifiable:

1. **Inline quick-capture bar with 1-tap Research toggle** (`issues/01-inline-quick-capture.md`): `.note-capture` form right below Notes header with `Jot a note or question…`, `✦ Research` toggle (`aria-pressed`), conditional `Add` button, `notesSummary` header subtitle, and Enter/click save via `api.add`.
2. **Status filter chips (`All`, `Ready`, `Pending`, `Scratch`)** (`issues/02-note-status-filter-chips.md`, after 01): `noteBucket`, `noteFilterChips`, `matchesNoteFilter` pure helpers + unit tests, `.note-filters` pill strip (auto-hidden for single-bucket lists, active chip kept when emptied + `Show all`), and auto-reset to `All` when quick-capturing a note outside the active filter.
3. **Research Dossier cards and 2-column compact note grid** (`issues/03-dossier-and-compact-note-grid.md`, after 01): `isDossierNote`, `layoutNotes`, `shortNoteDay` pure helpers + unit tests, refined full-width `.note-dossier` cards (`New findings` / `New answer`, follow-up count, slim `Make task` footer), and `.note-compact-grid` 2-column cards on phone (plus responsive desktop layout).

02 and 03 both depend only on 01 and can be built in either order (or in parallel).

## Out of Scope

- Changing the 5-tab `TabBar` (`src/components/TabBar.tsx`) or `< More` back navigation (already shipped in `more-and-tabbar-redesign`).
- Changing `NoteSheet`, `AddTaskSheet`, `ConfirmDeleteSheet`, or `useNotes` sync/caching mechanics.
- Changing any Amplify backend, DynamoDB schema, or MCP tools (`add_note`, `get_research_requests`, `post_research`).
