# 03: Calendar and Tasks

**What to build:** Restyle the complete Calendar and Tasks destinations and their detail and edit flows. Keep the day and week views, task lists and keyboard and touch workflows intact. Exercise entry from Today using its existing actions even if ticket 02 is still in progress.

**Blocked by:** [01 Radar design system, themes, navigation and Search](./01-radar-design-system-navigation-and-search.md)

**Status:** ready-for-agent

[Radar spec](../spec.md#navigation-and-full-destinations) · [Approved interactive prototype](../../../docs/mockups/radar/index.html) · [Acceptance checks](../spec.md#testing-decisions)

- [ ] Reproduce the Radar day strip, colour-coded event layout and desktop week grid. Preserve the full phone 24-hour timeline, initial scroll, day swipe, week controls, filters, gaps, all-day rows, overlaps, carried-over events, now marker and selected event.
- [ ] Open event details, copy notes, use meeting and calendar links, inspect a merged event and change a merge decision. Verify the same data and destinations, with no new calendar editing capability.
- [ ] Match the segmented Task views, chips, group counts, row metadata and desktop secondary column. Preserve Upcoming, Waiting and completed work, grouping, ordering, category and High filters, desktop search, Quick add and phone floating add.
- [ ] Exercise new and existing Tasks, including due picker and midnight defaults, time, reminders, categories, priority, notes, sources, repeat rules and validation. Test waiting follow-ups, roll-forward of a repeat, reopening and removal of an untouched next occurrence.
- [ ] Verify row opening, swipe actions, press-and-hold reordering, desktop controls, Undo, overdue rescue and completed-work actions. Confirm the order on Today, follow-up versus due-date moves, and exclusions for Booked Jobs. Keep all confirmation and cancellation paths.
- [ ] Compare matching states in Light and Dark at 390 × 844 and 1216 × 844 against the approved Radar prototype. Attach paired demo screenshots and account for every difference needed to preserve existing controls.
- [ ] Replay this ticket’s workflows with identical demo inputs in the pre-redesign and restyled app. Include repeatable checks and the results. Preserve existing behaviour, data, permissions and side effects. No additional required steps or backend changes.
