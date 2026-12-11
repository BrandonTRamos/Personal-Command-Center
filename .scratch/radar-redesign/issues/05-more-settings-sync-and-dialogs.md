# 05: More, Settings, sync and shared dialogs

**What to build:** Use Radar's More tiles to reach full pages and manage appearance, notifications and calendar sync. Make the shared sheet and dialog surfaces consistent across clients. Keep the actual controls and their existing entry points.

**Blocked by:** [01 Radar design system, themes, navigation and Search](./01-radar-design-system-navigation-and-search.md)

**Status:** ready-for-agent

[Radar spec](../spec.md#navigation-and-full-destinations) · [Approved interactive prototype](../../../docs/mockups/radar/index.html) · [Acceptance checks](../spec.md#testing-decisions)

- [ ] Show the four phone tiles for Notes, House, Orders and Net worth, the full-width AWS card and the utility rows. Check real counts, badges, order dots, research, cached summaries and never-opened fallbacks. Show no dollar figure on the Net worth tile. More must not trigger an AWS check.
- [ ] Tap every tile, interact with the full existing destination, and return. Notes, House, Orders and Net worth keep More selected. AWS opens full screen with Back to More. Verify More reselection, fresh summaries on return and direct desktop destinations. No summary-only substitute or new desktop route.
- [ ] Use the existing Settings sheet, More utilities and sync controls. Compare Auto/System, Light and Dark, push states and permissions, actual notification preferences, retry, sign-out, client-specific update surfaces, last sync, manual sync, in-progress, error and unavailable states. No demo-only switches or pages.
- [ ] Apply the shared surface treatment to phone bottom sheets and desktop dialogs, including grabbers, inputs, validation, confirmations and error notices. Screen-specific content stays with its owning ticket. Verify safe areas, field focus, drafts, keyboard clearance, stacked sheets, Escape, swipe-down and cancellation without losing the underlying screen.
- [ ] Exercise saved copies and a failed save in demo mode or existing isolated fixtures. Check preserved messages, retry behaviour, dismissal and focus return. Inspect the Web app’s Refresh banner and the iPhone app’s build banner in their existing states. Preserve the installed client’s update action, message, dismissal and offline behaviour. Leave device registration, permissions, sync frequency, persistence and sign-out logic untouched.
- [ ] Compare matching states in Light and Dark at 390 × 844 and 1216 × 844 against the approved Radar prototype. Attach paired demo screenshots and account for every difference needed to preserve existing controls.
- [ ] Replay this ticket’s workflows with identical demo inputs in the pre-redesign and restyled app. Include repeatable checks and the results. Preserve existing behaviour, data, permissions and side effects. No additional required steps or backend changes.
