# 02: Tappable stale-account banner

**Spec:** `.scratch/net-worth-redesign/spec.md` (section 3, stories 7 and 8). Visual reference: `.scratch/net-worth-redesign/mockup.png` (Light single-stale banner, Dark multi-stale banner, Legend #3).

**What to build:** Replace the static non-interactive `"1 account needs updating"` notice on Net worth (`src/screens/NetWorth.tsx`) with a danger-tinted full-width button that names the stale account and age (or shows the stale count when 2+ need updating) and opens `AccountSheet` directly for the oldest stale/missing-balance account on tap.

- **Pure helpers (`src/lib/netWorth.ts` — zero DOM):**
  - Export `StaleBanner` (`{ count: number; accountId: string; label: string }`), `staleAge(ageDays: number): string`, and `staleBanner(accounts: Account[], balances: Balance[], today: string): StaleBanner | null`.
  - Collect all open accounts (`!isClosed(a, today)`) whose `freshness(a, balances, today)` is `'out_of_date'` or `'no_balance'`; return `null` when empty.
  - Sort target priority so `accountId` selects `'no_balance'` accounts first, then oldest `latest.date` ascending, tie-broken by `KINDS.indexOf(a.kind)` then `byAccountName`.
  - Label wording:
    - `count === 1` and `'no_balance'`: `` `${account.name.trim()} has no balance yet` ``
    - `count === 1` and `'out_of_date'`: `` `${account.name.trim()} out of date (${staleAge(ageDays)})` `` where `staleAge` formats `>= 365` days as `${Math.round(ageDays / 365)} yr`, `>= 45` days as `${Math.round(ageDays / 30)} mo`, and `< 45` days as `${ageDays}d`.
    - `count >= 2`: `` `${count} accounts need updating` ``.
  - Keep existing `needsUpdatingLabel` exported so no existing unit tests break.
- **Interactive banner UI (`src/screens/NetWorth.tsx`, `src/networth.css`):**
  - Replace `<p className="nw-needs-update">` with `<button type="button" className="nw-needs-update" onClick={() => setEditing({ id: stale.accountId })}>` displaying `<ClockIcon size={15} strokeWidth={2.3} />` + `stale.label` on the left and `Update →` (`aria-hidden="true"`) on the right.
  - Style with `min-height: 44px`, `border-radius: 14px`, `background: var(--danger-bg)`, `border: 1px solid color-mix(in srgb, var(--danger) 24%, transparent)`, and `color: var(--danger)` (verified WCAG AA contrast in both Light and Dark themes, never color-only thanks to clock icon, explicit text, and `Update →`).
  - Once Brandon records a balance in the opened `AccountSheet`, the banner automatically advances to the next stale account or disappears when all accounts are fresh.

**Infrastructure:** none.

**Blocked by:** 01

**Status:** done

- [x] `staleAge` and `staleBanner` in `src/lib/netWorth.ts` handle none/closed, 1 out-of-date account (`d`/`mo`/`yr` age buckets), 1 missing-balance account, and 2+ stale accounts (deterministic oldest/no-balance target), with unit tests in `src/lib/netWorthOutOfDate.test.ts`
- [x] Static `<p className="nw-needs-update">` is replaced by a full-width danger-tinted `<button className="nw-needs-update">` (`min-height: 44px`) with clock icon, `stale.label`, and `Update →`
- [x] Tapping the banner opens `AccountSheet` directly for `stale.accountId` (e.g. demo `Student loan`), and saving a current balance updates/clears the banner immediately
- [x] `scripts/net-worth-browser-check.mjs` is updated to assert the single-stale (`Student loan out of date (2 mo)`) and multi-stale (`2 accounts need updating`) banner text and verify clicking the banner opens `Student loan`'s `AccountSheet`
- [x] Checked visually in demo mode (`VITE_DEMO=1`) at 375×812, 390×844, and 1280×900 in Light & Dark themes against `.scratch/net-worth-redesign/mockup.png`
- [x] `AGENTS.md` (Net worth section) and `CHANGELOG.md` are updated as required
- [x] `npm test`, `npm run lint`, `npm run build`, and `npm run build:iphone` pass

## Comments

2026-12-06: Built in PR #97 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/97). Review fixes: a long Account name now wraps onto a second line instead of being cut off, and the banner dims when pressed.
