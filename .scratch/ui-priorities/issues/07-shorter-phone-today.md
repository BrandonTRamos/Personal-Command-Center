# 07: Shorter phone Today

Spec: [spec.md](../spec.md), with mockups beside it.

**What to build:** Phone Today fits the day on one screen: a one-line summary, a compact Up next, the brief, and the first tasks.

**Blocked by:** 01 (Late means one thing), 02 (Shorter brief on the phone)

**Status:** done

- [x] At 390×844 with the demo data, the first task is fully visible above the tab bar without scrolling.
- [x] The header is the title and one line with the date, tasks due and late count. The late count opens Tasks and is hidden at zero. The greeting, busy-day line, chips and gear are gone.
- [x] Settings can still be reached from More and Search.
- [x] Up next is a compact card with the current or next event, what follows it, and its join button. The time strip is gone on both layouts. With nothing left today, it keeps its current message.
- [x] The day switch shares a row with Tasks and Schedule. It has next and previous arrows, and tapping the day's name returns to today.
- [x] Swiping between days still works, and + adds a task due on the selected day as before.
- [x] Research and briefing shortcuts keep their rules and sit below the tasks.
- [x] The Today and phone touch-target browser checks pass in Chromium and WebKit, including a check for the first task's position.
- [x] The matching reference docs, `docs/architecture.html` and `CHANGELOG.md` are updated in the same PR.
- [x] Light and Dark both work, touch targets are at least 44px, and nothing scrolls sideways at the widths this touches.

## Comments

- 2026-12-21: Done in #138.
