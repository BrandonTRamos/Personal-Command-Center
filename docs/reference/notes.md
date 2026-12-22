# Notes

`src/screens/Notes.tsx`, lazy-loaded; phone: More > Notes, desktop: Notes in the sidebar

- Notes newest first, in two card shapes (`layoutNotes` in `src/lib/notes.ts`, pure, tested; it keeps the order exactly, grouping each run of short notes between Dossiers into one compact row).
  - A **Research Dossier** (`.note-dossier`, tinted when it has findings) is a note with findings, or one over 220 characters or with 4 or more line breaks (`isDossierNote`):
    - a head row with the bold title and, while unseen, "New findings" / "New answer" in green words (`newResearch`'s kind; beside the findings line on an untitled note),
    - the text with line breaks kept and links clickable (with findings: first 4 lines in secondary ink; else 8 lines in the main ink),
    - the findings box ("✦ agent · when · 1 follow-up", `findingsMeta` + `followUpCount`, findings cut to 5 lines),
    - the latest follow-up (question 2 lines, answer 3),
    - a slim Ask strip (`AskFollowUp` `compact`: "Ask Research agent a follow-up…" with Ask ↵ in the link colour; the box and Ask are each 44px tall)
    - and a separated footer with author and time (`noteMeta`), agent spark and Make task (`NoteDossier` in `src/screens/Notes.tsx`).
  - Short notes are **compact cards** (`.note-compact-grid` → `.note-mini`): the title (2 lines) and text (3 lines, 4 untitled), with Make it a task and Delete in the sheet.
  - Both shapes show the status (Research ready, Researching or Quick note), source and day (`shortNoteDay`), with Read answer or Open note inside the same tappable area.
  - Phone has one column, desktop two. The short-note wrapper uses `display: contents`, so every card is laid out in list order.
  - On desktop every card keeps its own height: none stretches to match its neighbour. `placeInColumns` (`src/lib/noteColumns.ts`, pure, tested) puts each card, in list order, in the column that's free first, going left when the two end within 24px.
  - `useNoteColumns` (`src/lib/useNoteColumns.ts`) measures the cards and sets their column and top, again whenever cards come, go or change height. The cards' order in the page never changes, so Tab and screen readers follow the list. Its gap (14px) must match the column gap in `src/screens/notes.css`.
  - The list renders from `visible`, the notes under the status chip that's on.
  - Header: "5 notes · 1 research ready" (`notesSummary` in `src/lib/notes.ts`: the unseen findings and answers from `newResearch`, "1 answer ready" when the one new thing is an answer, else "· 2 researching" for notes still waiting on research) and a + button. On the phone, Search sits before +
- Quick capture (`.note-capture`, directly under the header on phone and desktop): a one-line "Jot a note or question…" box, a one-tap Research button (`aria-pressed`, check mark while on) and a + labelled Add that shows once something is typed.
  - Enter or Add checks it with `checkNote`, adds it through `api.add({ text, research })` with no title, clears the box, turns Research back off and keeps focus in the box for the next one, and goes back to All when the status chip that's on wouldn't show the new note (`filterForNewNote` in `src/lib/notes.ts`; a note added through +'s sheet does the same). + still opens the full sheet for a title or a longer note
- Status filters (the shared switch, `src/components/ViewSwitch.tsx`) sit under quick capture on both layouts.
  They show counts and allow one selection; tapping the chosen one goes back to All. All four fit at 375px with 25% larger text.
  See `BUCKETS`, `noteBucket`, `noteFilterChips` and `matchesNoteFilter` in `src/lib/notes.ts` for labels and membership.
  - No strip while every note sits in one bucket.
  - Ready has a dot while findings or an answer haven't been opened (`highlight`, from `newResearch`).
  - Tapping the chip that's on, or All, goes back to All.
  - The chip that's on stays, pressed, even once its last note is made into a task or deleted, with "No Ready notes." and Show all; in-memory only, so reopening Notes starts on All
- Tapping a card (outside its links, Ask strip and Make task) opens `NoteSheet` (`src/components/NoteSheet.tsx`): edit the title and text, Make it a task, Delete (confirmed) or Save. + opens the same sheet empty ("Add note").
  - Title optional (max 200), text required (max 5000): `checkNote` in `src/lib/notes.ts`, shared with the MCP tool
- Research: a switch in the sheet (new or existing notes) sets `research`.
  - While no findings have come back the card shows it as waiting: both card sizes say "Researching" with a clock; agents list those notes with `get_research_requests` (`researchQueue`: on the screen, no findings, oldest first) and answer with `post_research` (refused unless the note still asks and isn't a task: `researchRefusal`; replaces earlier findings; max 20000 characters, `checkFindings`).
  - Findings show below a divider on the card and in a shaded box in the sheet, "agent · when" (`findingsMeta`), links clickable, first 5 lines on a Dossier card and all in the sheet.
  - The sheet's Remove clears them on Save (with Undo before then); with Research still on, the note goes back in the queue.
  - `researchState` in `src/lib/notes.ts` decides none / requested / done
- Follow-up questions (`src/components/NoteFollowUps.tsx`): once a note has findings (`canAskFollowUp`: findings, not a task), an Ask box ("Ask a follow-up…", labelled with the agent that researched it, `askLabel`) sits under them on the card (outside the tap-to-open area) and in the sheet; Ask or Enter creates a `NoteFollowUp` at once (not on Save; Enter in the sheet doesn't save the note), max 1000 characters (`checkQuestion`).
  - Each shows "You · when", the question, then the agent's answer in a shaded box ("agent · when", `answerMeta`) or a "Waiting for an answer" tag.
  - The Dossier card shows the latest one (question cut to 2 lines, answer to 3) and the count in its findings line ("· 1 follow-up"); the sheet shows all (`followUpsOf`, oldest first).
  - Agents get unanswered ones from `get_research_requests` (`followUpQueue`: on notes still showing findings, oldest first) and answer with `post_research` + `follow_up_id` (`followUpRefusal`: the question exists, belongs to that note, the note isn't a task; answering again replaces the answer).
  - Deleting a note, or removing its findings (the sheet says follow-ups go too), deletes its follow-ups once the note's change has saved.
  - Demo mode has one answered follow-up (`mockFollowUps`) and leaves new questions waiting
- Make it a task (card or sheet; the sheet keeps unsaved edits) opens the add-task sheet filled in by `taskFromNote`: the title, else the text's first line (cut to 200), as the task title; the whole text as its notes unless that's just the title, then any findings ("Research (agent):") and follow-ups ("Follow-ups:" with "Q: …" / "A (agent): …"); due today; an agent's note keeps the agent as the task's source.
  - Adding it creates the task, then sets the note's `taskId` so it leaves Notes, with "Moved to Tasks: …" and Undo for 8 seconds (deletes the task, clears `taskId`).
  - Notes with a `taskId` stay in the table but never show (`shownNotes`)
- Live lists, saved on the device (`dataCache` parts `notes` and `noteFollowUps`), with changes shown at once through `useOptimisticList` (`src/lib/useNotes.ts`); demo notes in `mockNotes` (`src/data/mock.ts`).
  - Agents add notes with the MCP `add_note` tool.
  - Notes are kept until deleted (cleanup doesn't touch them)
