# 01: Radar design system, themes, navigation and Search

**What to build:** Open Command Center in either appearance, find an existing item through Search and move between pages using the approved Radar navigation. Establish shared colours, typography, icons, card surfaces and control states through this working flow first. Leave screen-specific composition to tickets 02–07.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

[Radar spec](../spec.md#use-one-design-on-the-existing-clients) · [Approved interactive prototype](../../../docs/mockups/radar/index.html) · [Acceptance checks](../spec.md#testing-decisions)

- [ ] Match the reference palette, Manrope scale, spacing, corner radii, dividers and active, disabled, focus and warning treatments. Keep the existing 900 px layout boundary, safe areas and scroll clearance. No sample data, preview controls or layout chooser ship.
- [ ] Keep System, Light and Dark in sync with the existing stored preference, first paint, browser bar, desktop selector and system changes. Exercise reload, blocked storage and an open draft. Changing appearance preserves focus, content, scroll position, date and selection.
- [ ] The phone retains Today, Calendar, Tasks, Briefings and More in the frosted floating capsule. Verify the selected pill, badges, collapsing titles and reachable last rows. A linked destination still selects the correct tab.
- [ ] The desktop has the 84 px icon rail, recognizable sweeping radar mark, active state and all existing destinations. Verify direct access to House, Search, Settings, appearance and sync, with names available on hover, focus and to assistive technology. Respect Reduce Motion.
- [ ] Open Search by touch and keyboard, including Command/Control+K and slash. Compare phone keyboard focus, results, empty state, result destinations, dismissal, Back and notification routing. Searching must not trigger new remote requests.
- [ ] Use a reproducible demo day for the paired visual and behaviour checks below. Record the baseline revision, fixture state and clock so the other tickets can repeat the comparison. The remaining screens must still work before their own redesigns land.
- [ ] Compare matching states in Light and Dark at 390 × 844 and 1216 × 844 against the approved Radar prototype. Attach paired demo screenshots and account for every difference needed to preserve existing controls.
- [ ] Replay this ticket’s workflows with identical demo inputs in the pre-redesign and restyled app. Include repeatable checks and the results. Preserve existing behaviour, data, permissions and side effects. No additional required steps or backend changes.
