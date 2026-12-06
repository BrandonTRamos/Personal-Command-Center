# 02: Inline Join link and merged-calendar badge on event blocks

**Spec:** `.scratch/calendar-redesign/spec.md` (section 3, stories 8 to 11). Visual reference: `.scratch/calendar-redesign/mockup.png`.

**What to build:** Enrich timed event blocks on the phone Calendar screen (`src/screens/Calendar.tsx`) so meetings with a link can be joined in one tap and merged multi-calendar events are recognizable at a glance, without breaking accessibility or crowding short/overlapping blocks.

- **Positioned wrapper (`.cal-ev-wrap`):** Wrap each timed block in `.cal-events` with a positioned `.cal-ev-wrap` (using `blockStyle`) holding the full-size `<button type="button" className="cal-ev">` (which opens `EventSheet`) and, when applicable, a sibling `<a className="cal-ev-join">` overlaid at the top-right (avoiding nested interactive `<a>` inside `<button>`).
- **Direct `Join ↗` link:** Shown when `e.meetingUrl` is present and the block is neither short (`e.end - e.start < 50`) nor narrow (`(slot?.cols ?? 1) > 1`). Uses `linkAttrs(e.meetingUrl, isAppleMobile())` from `src/lib/links.ts`, sets `aria-label={`Join ${e.title}`}`, reserves right padding on `.cal-ev-title` (`data-has-join`) so titles truncate cleanly before the pill, and expands its hit target via `::after` (`inset: -6px`) so it is easy to tap on iPhone without opening `EventSheet`.
- **Merged-calendar badge:** Add a pure `mergedLabel(event)` helper in `src/lib/calendars.ts` returning `null` for single-calendar events, `"Work + Family"` for 2 distinct calendars (in `copies` priority order), or `"Work + 2"` for 3+. Render `.cal-ev-merged` in the top-right of `.cal-ev` when `mergedLabel(e)` is non-null, `!isShort`, `!isNarrow`, and no `Join ↗` button is shown on that block (`Join ↗` wins when both apply; the split left border still signals the merge).

**Infrastructure:** none.

**Blocked by:** 01

**Status:** done

- [x] `mergedLabel` in `src/lib/calendars.ts` returns `null` for unmerged events, `"<First> + <Second>"` for 2 distinct calendars, `"<First> + <N>"` for 3+, and deduplicates repeated calendar names, with unit tests in `src/lib/calendars.test.ts`
- [x] Timed event blocks use valid accessible markup (no `<a>` nested inside `<button>`); tapping `Join ↗` opens `meetingUrl` via `linkAttrs(e.meetingUrl, isAppleMobile())` without opening `EventSheet`, while tapping anywhere else on the block opens `EventSheet`
- [x] `Join ↗` and the merged-calendar badge are hidden on short (`< 50 min`) and narrow (overlapping side-by-side) blocks; when a block has both `meetingUrl` and `copies.length > 1`, `Join ↗` takes the top-right slot
- [x] Long event titles truncate cleanly with ellipsis before `Join ↗` or the merged badge instead of colliding
- [x] Checked visually in demo mode (`VITE_DEMO=1`) at 375×812 and 390×844 in both Light and Dark themes against `.scratch/calendar-redesign/mockup.png`
- [x] `AGENTS.md` (Calendar section) and `CHANGELOG.md` are updated as required
- [x] `npm test`, `npm run lint`, `npm run build`, and `npm run build:iphone` pass

## Comments
- 2026-12-05: Built in PR #90 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/90).
