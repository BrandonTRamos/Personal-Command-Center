# 07: Net worth and AWS

**What to build:** Open the complete Net worth and AWS destinations in Radar. Make trends, Account rows, instance status and costs readable at both sizes while keeping financial privacy, data access, refresh behaviour and control eligibility unchanged.

**Blocked by:** [01 Radar design system, themes, navigation and Search](./01-radar-design-system-navigation-and-search.md)

**Status:** ready-for-agent

[Radar spec](../spec.md#navigation-and-full-destinations) · [Approved interactive prototype](../../../docs/mockups/radar/index.html) · [Acceptance checks](../spec.md#testing-decisions)

- [ ] Match the Net worth total, change, chart, periods, Assets, Debts, Kind breakdown and Account rows. Compare identical figures, dates, chart interaction, start date, missing history, Out of date indicators and reminder choices. Hide amounts must mask the same data after a theme change and reload.
- [ ] Exercise Account creation and editing, Balance history, corrections, closing, reopening and deletion with cancellation. Verify stale and Closed states. Compare Fidelity review, matching, ignored entries, errors and Holdings using synthetic files only. Follow ADRs 0002 and 0003. Net worth remains calculated from Balances alone.
- [ ] Match the AWS cards, status tones, charts and details. Preserve independent, initially collapsed EC2, Apps and Costs sections. Compare app and deployment details, project and period selections, breakdowns, forecasts, errors and existing freshness and refresh limits.
- [ ] Use isolated simulated resources to compare action visibility for eligible and ineligible instances, disabled and transitioning states, and confirmation or cancellation for each existing action. Do not operate real instances or query paid services. No new polling or permission changes.
- [ ] Verify full-page navigation from More and the desktop rail, Back, Search and direct entry where supported. Reopening More must not expose Net worth amounts or cause an extra AWS refresh. Test with existing navigation even if ticket 05 is pending.
- [ ] Compare matching states in Light and Dark at 390 × 844 and 1216 × 844 against the approved Radar prototype. Attach paired demo screenshots and account for every difference needed to preserve existing controls.
- [ ] Replay this ticket’s workflows with identical demo inputs in the pre-redesign and restyled app. Include repeatable checks and the results. Preserve existing behaviour, data, permissions and side effects. No additional required steps or backend changes.
