# 02: Today, animated radar, agent brief and schedule

**What to build:** Reproduce the approved Today screen at both sizes. On the phone, show the next meeting first and actionable one-off agent items immediately underneath. On desktop, put task progress and the queue beside meetings and the brief. Use the existing data and actions on both clients.

**Blocked by:** [01 Radar design system, themes, navigation and Search](./01-radar-design-system-navigation-and-search.md)

**Status:** ready-for-agent

[Radar spec](../spec.md#today-on-the-phone) · [Desktop](../spec.md#today-on-desktop) · [Motion](../spec.md#radar-motion) · [Approved interactive prototype](../../../docs/mockups/radar/index.html) · [Acceptance checks](../spec.md#testing-decisions)

- [ ] Keep the phone header, Search, Settings, day summary shortcuts and Add task reachable. Place Up next above Your brief, then Tasks and Schedule, research and a compact Briefings preview. Keep research routing for one update versus several. Tasks and HTML editions never occupy the agent card.
- [ ] Use the desktop 1.38-to-1 columns. Put progress and Task queue on the left, Up next, Your brief and short Briefings preview on the right. Display real day counts and progress only from available data. Preserve the full timeline, all-day events, day controls, per-item brief actions and All tasks.
- [ ] Match the dial sizes, gradient, fixed rings and progress marks. A constant clockwise sweep takes 5.2 seconds. Each contact pulses as the beam reaches it, with a fading echo. Verify one full turn, clear and Undo, a pane or theme change without a phase jump, and live Reduce Motion changes. The still dial never blocks interaction.
- [ ] Check Now, upcoming, merged, conflicting and empty calendars, including tomorrow's fallback. Details and provider-specific Join remain separate. Preserve out-of-office, all-day and background exclusions, event colours, time strip, place and links.
- [ ] Show every visible summary with source, text and links. Test a live arrival, a returning snooze, one item, none and the compact all-clear state. Check completion, Make task with source and links, inline snooze choices, cancel, done counts and eight-second Undo including the last item. No duplicate Task or changed date.
- [ ] Tasks and Schedule share the shown day while the header, meeting and brief stay on today. Compare day stepping, swipe precedence, reorder, follow-up moves, desktop completion, notes, Undo, Add task due date and Calendar handoff across midnight. The preview still opens the newest unread briefing under the existing visibility rules.
- [ ] Compare matching states in Light and Dark at 390 × 844 and 1216 × 844 against the approved Radar prototype. Attach paired demo screenshots and account for every difference needed to preserve existing controls.
- [ ] Replay this ticket’s workflows with identical demo inputs in the pre-redesign and restyled app. Include repeatable checks and the results. Preserve existing behaviour, data, permissions and side effects. No additional required steps or backend changes.
