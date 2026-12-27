# Notes

Lazy `src/screens/Notes.tsx` serves More > Notes on phone and the desktop rail. Shared rules in `src/lib/notes.ts`. Keep linked tasks out of the visible list and agent queues.

## Cards, Dossiers and columns

- `layoutNotes` preserves newest-first order, grouping runs of short notes between Dossiers. `isDossierNote` selects Dossiers for findings, over 220 characters or at least four line breaks.
- `NoteDossier` (`.note-dossier`) tints cards with findings. Show bold title and green New findings or New answer from `newResearch`. On untitled notes put the flag by findings.
- Keep line breaks and links. Show eight lines normally or four in secondary ink above findings. Limit findings to five lines with agent, time and count (`findingsMeta`, `followUpCount`). Show latest follow-up with two lines of question and three of answer.
- `AskFollowUp` in `compact` mode uses a 44px box and Ask button. Separate footer with author and time (`noteMeta`), agent indicator and Make task.
- Compact cards (`.note-compact-grid` and `.note-mini`) show two title lines and three text lines (four untitled). Move task conversion and deletion to the sheet.
- Both shapes show status, source, `shortNoteDay` and Read answer or Open note in the same target.
- Phone uses one column, desktop two. Keep `display: contents` on the short-note wrapper. `placeInColumns` in `src/lib/noteColumns.ts` places cards at natural height in the first free column, left when ends differ by 24px or less.
- `src/lib/useNoteColumns.ts` remeasures on additions, removals and height changes. Preserve DOM order for Tab and screen readers. Match the 14px gap in `src/screens/notes.css`.

## Header, quick capture and status filters

- `notesSummary` counts notes and unseen findings or answers, distinguishing one answer. Without new results, show the researching count. Phone puts Search before +.
- `submitCapture` in `src/screens/Notes.tsx` handles the one-line `.note-capture` under the header (`src/screens/notes.css`). Research toggles `aria-pressed` and a check mark. Show Add once typing starts.
- Enter or Add validates via `checkNote`, calls `api.add({ text, research })` without a title, clears text and Research and keeps focus. + opens the full sheet. Both return to All via `filterForNewNote` if the active filter would hide the new note.
- `src/components/ViewSwitch.tsx` shows four single-select statuses with counts below capture. Fit at 375px with 25% larger text. Use `BUCKETS`, `noteBucket`, `noteFilterChips` and `matchesNoteFilter` before layout.
- Hide the strip with only one bucket unless preserving a selection. Ready shows a dot for unseen research (`highlight`). Even after the last match is converted or deleted keep the active option pressed with an empty message and Show all. Tap it, choose All or reopen Notes to reset.

## Editing and validation

- Tapping outside links, Ask and Make task opens `src/components/NoteSheet.tsx` with title, text, Make it a task, confirmed Delete and Save. + opens it empty.
- `checkNote` in `src/lib/notes.ts` also serves MCP. Optional title up to 200 characters, required text up to 5000.

## Research requests and findings

- The sheet's Research switch sets `research`. `researchState` in `src/lib/notes.ts` distinguishes none, requested and done. Both card sizes show Researching with a clock while waiting.
- `get_research_requests` uses `researchQueue` for visible requested notes without findings, oldest first.
- `post_research` requires the note still be requesting research and unlinked to a task (`researchRefusal`). Replace findings up to 20000 characters (`checkFindings`).
- Use `findingsMeta` and clickable links on the card and in the shaded sheet box. Show all findings in the sheet. Remove takes effect on Save, with Undo until then. If Research stays on, requeue.

## Research follow-up questions and answers

- `canAskFollowUp` requires findings and no task. `src/components/NoteFollowUps.tsx` puts Ask below findings outside the card's main target and in the sheet. Include researching agent via `askLabel`.
- Ask or Enter creates `NoteFollowUp` immediately, independently of sheet Save. Limit to 1000 characters (`checkQuestion`).
- Show author and time, question, then Waiting for an answer or shaded answer with `answerMeta`. Card shows count and latest. Sheet lists all via `followUpsOf` oldest first.
- `get_research_requests` includes unanswered questions on notes still showing findings via `followUpQueue` oldest first. `post_research` plus `follow_up_id` replaces the answer. `followUpRefusal` verifies question, parent and absence of task.
- After saving deletion of a note or its findings, delete its follow-ups too. Warn in the sheet before removal. Demo `mockFollowUps` includes one answer and leaves new questions pending.

## Make it a task and Undo

- Opening the Add task sheet from a card or sheet preserves unsaved edits. `taskFromNote` in `src/lib/notes.ts` takes the title or first line (200 characters), defaults to today and keeps an agent source.
- Task notes include text unless it repeats the title, then findings and follow-up questions and answers with agent attribution.
- `addTask` in `src/screens/Notes.tsx` creates the task. `moveToTask` in `src/lib/useNotes.ts` hides the note immediately and persists `taskId` only after the task saves. `shownNotes` excludes linked rows.
- Undo within eight seconds deletes the new task and clears the link.

## Live list, storage and add_note

- `src/lib/useNotes.ts` uses `useOptimisticList` for live updates. Save `notes` and `noteFollowUps` via `dataCache`. Demo uses `mockNotes` in `src/data/mock.ts`.
- Agents create notes via `add_note`. Retain until deleted.
