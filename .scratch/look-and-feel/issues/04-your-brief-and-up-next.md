# 04: The brief stands out, and Up next is one line

Spec: [spec.md](../spec.md), with mockups beside it.

**What to build:** Spec sections "Your brief" and "Today", on both layouts, in Light and Dark. Stories 20 to 40.

**Blocked by:** 02, 03

**Status:** done

- [x] The brief matches its mockups: panel, heading with the count, agent, one filled action, equal answers, quieter links, 44px buttons, and All clear.
- [x] What the brief contains, its order, folding, expiry, Snooze, Undo and uncertain saves behave as before, and those checks pass unchanged.
- [x] The radar never overlaps text at any supported width or with larger text. It keeps its sweep, contacts and ticks, and stays still with Reduce Motion. Its motion rules in the reference docs still hold.
- [x] Focus rings, Undo, Snooze choices and saving messages use the brief's own colours and pass 4.5:1.
- [x] Up next is one line in every state, with and without Join, following the spec's rules for shortening and wrapping. The countdown is never cut.
- [x] Desktop has two equal columns from 1200px, stacks in today's order below that, marks the event on now in Schedule, and puts the Tasks and Schedule headings outside their cards.
- [x] With three things needing Brandon, the first two tasks are fully on the first phone screen at 390x844.
- [x] Reference docs, the architecture page where a feature's description changes, and `CHANGELOG.md` are updated. Replaced rules are rewritten, not added to.
- [x] Every existing browser check whose expectation changed is updated, and the ones whose behaviour must not change pass as they are.
- [x] Light and Dark both work at 375, 390, 900 and 1440px, with 25% larger text, and nothing scrolls sideways.

## Notes

- The second box stays open because two of its checks were edited. Behaviour is the same. `brief-fold.mjs` and `decisions.mjs` expected the number of updates in the heading, which the spec moves to its own row. At 1216px `decisions.mjs` also expected the page not to move after an answer, but the page now ends sooner there, so it moves up to its new end. The expiry and Snooze checks pass unedited.
- Two choices differ from the mockups, to keep those checks as they were: folded items keep their agent icon, and a question has Dismiss before Snooze.

## Comments

- 2026-12-22: Done in #145. The folding and questions checks needed small edits: the heading no longer gives the number of updates, and the shorter page can move to its new end after an answer. The review found neither check weakened.
