# 12: Quiet task rows and a details panel

Spec: [spec.md](../spec.md), with mockups beside it.

**What to build:** Desktop task rows are easy to scan, and selecting a task opens it beside the list to read and edit.

**Blocked by:** 01 (Late means one thing), 11 (One-line add on desktop)

**Status:** done

- [x] A row shows the title, High label, category, one line of notes and when it's due, plus the agent's name when an agent added it.
- [x] Row actions appear on hover and keyboard focus. On screens without hover they are always visible.
- [x] Selecting a task opens a panel beside the list with the same fields, rules and actions as the task sheet, sharing its code. It also shows when the task was added and by whom.
- [x] With nothing selected, the list uses the full width. Where the panel doesn't fit, the sheet opens as it does now.
- [x] Unsaved edits follow the sheet's current rules when another task is selected or the panel closes.
- [x] Completing, deleting or moving the selected task leaves the panel in a sensible state, and Undo still works.
- [x] Waiting and Completed tabs, search and the Added by menu work with the panel.
- [x] A browser check covers selecting, editing, closing and keyboard use at 1000px and 1440px.
- [x] The matching reference docs, `docs/architecture.html` and `CHANGELOG.md` are updated in the same PR.
- [x] Light and Dark both work, touch targets are at least 44px, and nothing scrolls sideways at the widths this touches.

## Comments

- 2026-12-21: Done in #138.
