# Net worth screen improvements

**Status:** draft

## Visual Reference

Implementing agents should inspect both screenshots below before changing UI code.

### Authoritative Visual Target (Light & Dark + Component States)

![Net worth redesign visual reference (Light and Dark themes, including Hide amounts)](./mockup.png)

### Original Concept Screenshot

![Original Net worth improvement concept](./concept.png)

> **Notes for implementing agents:**
> - **`./mockup.png` is the authoritative visual target** for layout, spacing, Light/Dark theme tokens, `Hide amounts` privacy masking, and component states (header CSV import promotion, unified compact hero card, tappable stale-account banner, and per-account 1M deltas).
> - Five intentional repository invariants where `./mockup.png` supersedes or clarifies `./concept.png`:
>   1. **Existing 7-tab floating `TabBar` stays untouched:** Consolidating the bottom tab bar is out of scope for this spec.
>   2. **Global `<SearchButton />` stays at the top right of the phone screen:** On phone, `< More` (left) and `<SearchButton />` (right) share the slim `.nw-top-bar` row above `.screen-head`, giving the title row room for the 3 full 44×44px Net worth actions (`Import CSV ↑`, `Hide amounts`, `+`) cleanly down to 375px without wrapping `"Net worth"`.
>   3. **Accounts remain grouped by Kind with subtotals:** Preserve the 5 Kind groups (`Retirement`, `Investments`, `Cash`, `Property`, `Debt`) with their `.nw-group-head` subtotals and collapsed `Closed` list. Compacting the hero card and header pulls the first Kind group (`Retirement` + its top rows) above the fold on a 390×844 phone.
>   4. **Keep `"History starts"` footer and honest `since <date>` anchor:** Retain the slim `History starts` button at the bottom of the hero card (opening `NetWorthStartDateSheet`) and keep the `since <date>` anchor on the change line so clamped start dates remain truthful.
>   5. **Shared phone + desktop component:** Unlike Today/Calendar/Tasks, `src/screens/NetWorth.tsx` serves both phone (`desktop={false}`) and desktop (`desktop={true}` via `.net-worth-desktop`). Every improvement must render cleanly at both 375–390px phone widths and 1280px desktop two-column layout in Light and Dark themes.

## Problem Statement

The Net worth screen (`src/screens/NetWorth.tsx`) already covers Accounts, Balances, interactive history charting, Fidelity CSV imports, Holdings, Close/Reopen/Delete, and privacy masking (`Hide amounts`), but four layout and workflow frictions slow down quick check-ins on 375–390px phones:

1. **Accounts are pushed completely below the fold.** The overview stack currently burns ~680px before the first Account appears: a tall hero card (`"Today"` label, 40px figure, 150px chart, full-width `3 months / 1 year / All` segmented bar, Assets/Debts tiles, `History starts` footer), a separate Asset Allocation card (`KindBar`), a static stale-account notice, and a full-width `"Import from Fidelity"` button. On a 390×844 phone, zero accounts are visible on load.
2. **Updating a stale account requires scrolling and hunting.** The `"1 account needs updating"` line (`<p className="nw-needs-update">`) is non-interactive and doesn't name the stale account. When `Student loan` is 2 months out of date, Brandon has to scroll past Retirement, Investments, Cash, and Property all the way down to Debt just to tap it.
3. **No at-a-glance monthly movement per account or debt ratio.** Seeing whether an individual account grew or shrank over the past month requires opening each `AccountSheet` and checking Balance history, and gauging leverage requires mentally dividing Debts by Assets.
4. **`Import from Fidelity` occupies permanent primary scroll real estate.** Most check-ins are quick reads rather than CSV uploads, yet the full-width import button sits permanently above the Accounts list instead of living cleanly alongside Hide amounts and `+` in the header.

## Solution

Compact the Net worth overview into a single high-signal hero card, promote CSV import into the header, make the stale-account banner jump directly into updating, and surface 1M movement on each account row—without changing the data model, Amplify backend, MCP tools, `AccountSheet` / `FidelityReviewSheet`, or bottom `TabBar`:

- **Compact unified hero card:** Place a mini `3M | 1Y | All` switch inline beside the Net worth figure, style the change line as a compact single-line directional indicator (`▲ $12,400 (+2.5%) · since Dec 1, 2025`), tighten the chart plot height with a soft vertical area fill (keeping the line stroke in `--text`), show the debt-to-assets ratio (`Debts · 37% ratio`) on the Debts tile, merge the Asset Allocation bar and compact percentage key directly inside the hero card, and keep the slim `History starts` footer row at its base.
- **Promote CSV import to header:** Move `"Import from Fidelity"` into `.nw-head-actions` as a 44×44px round upload icon button (`aria-label="Import from Fidelity"`, available even when `count === 0` so new users can import immediately), pairing `< More` with `<SearchButton />` in a slim `.nw-top-bar` row on phone so all 3 action buttons fit cleanly at 375px. Keep `importNote` feedback/error messages visible below the hero card.
- **Tappable stale-account banner:** Replace the static `<p className="nw-needs-update">` with a danger-tinted full-width `<button>` that names the account and age when 1 account is stale (`Student loan out of date (2 mo) · Update →`) or shows the count when 2+ are stale (`2 accounts need updating · Update →`), opening `AccountSheet` directly for the oldest stale/missing-balance account on tap.
- **Per-account 1M deltas (privacy-safe):** Compute each open account's 1-month balance change and render it directly beneath the row balance (`+$2,180 (1M)` for assets up, `-$620 (1M)` in `--ok` green for debt paydown, omitted when stale or single-balance), strictly masked to `•••• (1M)` in muted text when `Hide amounts` is active so zero `$` characters ever appear.

## User Stories

### Header & CSV Import

1. As Brandon, I want `"Import from Fidelity"` promoted to an icon button beside Hide amounts and `+` in the header, so that the full-width import button stops pushing my Accounts below the fold while remaining one tap away (including when I have 0 accounts).
2. As Brandon, I want `< More` and global `<SearchButton />` to sit cleanly above the `Net worth` title row on phone, so that `"Net worth"` never wraps onto two lines at 375px and every header icon stays a full 44×44px touch target.
3. As Brandon, I want Fidelity import errors and `"Updated N accounts from Fidelity · …"` confirmations (`importNote`) to still appear clearly near the top of the screen after picking a file.

### Compact Unified Hero Card

4. As Brandon, I want the `3M`, `1Y`, and `All` period pills inline beside my Net worth figure and the Asset Allocation bar merged inside the hero card, so that my first Account group is visible above the fold on a 390×844 phone.
5. As Brandon, I want the Debts tile to show my debt-to-assets ratio (`Debts · 37% ratio`) whenever both Assets and Debts are positive, so that I can track leverage at a glance without math.
6. As Brandon, I want the hero chart to stay interactive (touch/drag/hover readout, keyboard arrows, right-gutter labels, start/end dates, and `History starts` footer) with a slightly more compact height and subtle area fill beneath the `--text` stroke.

### Tappable Stale-Account Banner

7. As Brandon, I want the stale-account banner to name the account and approximate age when a single account is out of date (`Student loan out of date (2 mo)`), or show the total count when multiple need updating (`2 accounts need updating`), with a clear `Update →` affordance.
8. As Brandon, I want tapping the stale-account banner to immediately open `AccountSheet` for the oldest stale (or missing-balance) account, so that I can record a balance without scrolling down to Debt.

### Per-Account 1M Deltas & Hide Amounts Privacy

9. As Brandon, I want each up-to-date account with at least a month of history to display its 1M change (`+$2,180 (1M)` or `-$620 (1M)`) under its current balance, coloring Asset gains and Debt paydowns favorable (`--ok`) and Asset drops / Debt increases unfavorable (`--danger`).
10. As Brandon, I want stale accounts (no new balance in the last month) and newly created single-balance accounts to omit the 1M delta rather than displaying a misleading `$0 (1M)`.
11. As Brandon, I want `Hide amounts` to mask every dollar figure on the page—including every per-account 1M delta (`•••• (1M)` in neutral muted ink) and the hero change line (`▲ •••• (+1.4%) · since Sep 6` in neutral `--text-2`, never red/green)—while keeping percentages (`37% ratio`, `31%` shares), the chart line, names, dates, and Out of date marks visible with zero `$` characters anywhere on screen.

## Implementation Decisions

### 1. Header Layout & CSV Import Promotion (`src/components/Icons.tsx`, `src/screens/NetWorth.tsx`, `src/networth.css`)

Reference: top bar and header in both phones and Legend #1 in `./mockup.png`.

- **Upload icon (`src/components/Icons.tsx`):** Export `UploadIcon` (upward arrow over tray, matching existing `Icon` stroke/viewBox conventions: `<path d="M12 16V4M7 9l5-5 5 5M5 20h14" />`).
- **Phone top utility row (`src/screens/NetWorth.tsx`):**
  - When `!desktop`, render a flex row `<div className="nw-top-bar">` containing `{onBack ? <button className="link-btn more-back" ...>...</button> : <span />}` on the left and `<SearchButton />` on the right.
  - Keep `.more-back` min-height `44px` and `<SearchButton />` `44×44px`, keeping Search at the top right of the phone screen per `AGENTS.md`.
- **Header action cluster (`.nw-head-actions`):**
  - Order left-to-right:
    1. **Import from Fidelity:** `<button type="button" className="icon-btn outline" aria-label="Import from Fidelity" title="Import from Fidelity" onClick={() => fileInput.current?.click()}><UploadIcon size={18} /></button>` (rendered whenever `api.ready || count > 0`, including when `count === 0` so Brandon can bootstrap from CSV; keep the hidden `<input ref={fileInput} type="file" accept=".csv,text/csv" className="sr-only" tabIndex={-1} aria-hidden="true" data-testid="fidelity-file" ... />` mounted right beside it).
    2. **Hide amounts (when `count > 0`):** existing `<button type="button" className="icon-btn outline" data-active={hidden || undefined} aria-pressed={hidden} aria-label={toggleLabel(hidden)} title={toggleLabel(hidden)} onClick={toggleHidden}>...</button>`. Add subtle active border/tint styling on `[data-active='true']` so it's unmistakable when privacy mode is on (as shown in the Dark phone of `./mockup.png`).
    3. **New account:** existing `<button type="button" className="icon-btn solid" aria-label="New account" onClick={() => setEditing({ id: null })}><PlusIcon /></button>`.
  - Remove the old `<div className="nw-import">` full-width button from `.nw-overview`.
  - Keep `{importNote && <p className={importNote.error ? 'nw-import-note account-error' : 'nw-import-note'} role={importNote.error ? 'alert' : 'status'}>{importNote.text}</p>}` rendered in `.nw-overview` right below the stale banner (or below the empty state when `count === 0`) so upload errors and `"Updated N accounts from Fidelity · …"` confirmations remain immediately visible.
  - Tighten `.nw-head-actions` gap to `6px` on phone (`8px` on desktop) so `3 × 44px + 2 × 6px = 144px` leaves ≥ 179px for `"Net worth"` on a 375px screen.

### 2. Compact Unified Hero Card (`src/lib/netWorth.ts`, `src/lib/netWorthChart.ts`, `src/components/NetWorthChart.tsx`, `src/screens/NetWorth.tsx`, `src/networth.css`)

Reference: `.hero` card in both phones and Legend #2 in `./mockup.png`.

- **Pure helpers:**
  - In `src/lib/netWorth.ts` (zero DOM):
    - Export `KIND_SHORT_LABELS: Record<AccountKind, string> = { retirement: 'Retire', investments: 'Inv', cash: 'Cash', property: 'Prop', debt: 'Debt' }` and `kindShortLabel(kind: AccountKind): string` for the compact single-row allocation legend on narrow screens (keep `kindLabel` for group headings, `aria-label`, and full desktop labels).
    - Export `debtRatioLabel(assets: number, debts: number): string | null`: returns `null` when `assets <= 0 || debts <= 0`; otherwise `${Math.round((debts / assets) * 100)}% ratio`.
  - In `src/lib/netWorthChart.ts` (zero DOM):
    - Add `shortLabel` to `PERIODS`: `{ id: '3m', label: '3 months', shortLabel: '3M' }`, `{ id: '1y', label: '1 year', shortLabel: '1Y' }`, `{ id: 'all', label: 'All', shortLabel: 'All' }`.
    - Keep `changeLine(change, today, hidden)` intact for backwards compatibility with existing callers/tests, AND export a structured hero change formatter:
      ```ts
      export type ChangeDirection = 'up' | 'down' | 'flat'
      export type HeroChange = {
        direction: ChangeDirection
        text: string
        ariaLabel: string
      }
      export function heroChange(change: NetWorthChange | null, today: string, hidden = false): HeroChange | null
      ```
      - Returns `null` when `!change`.
      - When `change.amount === 0`: `{ direction: 'flat', text: \`No change · since \${chartDay(change.since, today)}\`, ariaLabel: changeLine(change, today, hidden) }`.
      - When `change.amount > 0`: `text` is `` `▲ ${shownMoney(change.amount, hidden)}${pct} · since ${chartDay(change.since, today)}` `` where `pct` is `` ` (+${fPercent.format(change.percent)})` `` when `change.percent !== null` else `''`; `direction: 'up'`.
      - When `change.amount < 0`: `text` is `` `▼ ${shownMoney(Math.abs(change.amount), hidden)}${pct} · since ${chartDay(change.since, today)}` `` where `pct` is `` ` (-${fPercent.format(Math.abs(change.percent))})` `` when `change.percent !== null` else `''`; `direction: 'down'`.
      - `ariaLabel` uses `changeLine(change, today, hidden)` (`"Up $12,400 (2.5%) since Dec 1, 2025"` / `"Up •••• (2.5%) since Dec 1, 2025"`) so screen readers read natural words instead of triangle glyphs.
- **Hero card layout (`<section className="card nw-figure" aria-label="Net worth today">`):**
  - Drop the redundant `"Today"` eyebrow span (the `aria-label="Net worth today"` and chart `"Today"` end label already convey it).
  - **Header block (`.nw-hero-header`):**
    - `.nw-hero-top`: flex row (`align-items: center; justify-content: space-between; gap: 8px`) containing ONLY `<strong className="nw-figure-amount" data-negative={!hidden && day.netWorth < 0}>` on the left (`34px` font on phone, `40px` on desktop) and the compact `.nw-periods-mini` segmented control (`3M` / `1Y` / `All`, each button having `aria-label={p.label}`, `aria-pressed={period === p.id}`, and `::after` vertical hit-area expansion to ≥ 44px) on the right when `points.length > 1`.
    - Directly below `.nw-hero-top` (spanning full card width so it never wraps): `<span className="nw-change" data-dir={hidden ? 'flat' : change.direction} aria-label={change.ariaLabel}>{change.text}</span>`.
      - CSS colors: `[data-dir='up'] { color: var(--ok); }`, `[data-dir='down'] { color: var(--danger); }`, `[data-dir='flat'] { color: var(--text-2); }`. When `hidden` is true, `data-dir="flat"` guarantees no positive/negative color leak.
  - **Chart (`src/components/NetWorthChart.tsx`, `src/networth.css`):**
    - Keep the stroke `<path className="nw-line" ... />` in `var(--text)` (never green in dark mode, preserving `AGENTS.md`).
    - Add a soft vertical `<linearGradient>` SVG fill path underneath `.nw-line` closing down to `y = HEIGHT` (`areaPath = \`${path} L${last.x.toFixed(2)},${HEIGHT} L${first.x.toFixed(2)},${HEIGHT} Z\``), using `useId()` for a collision-free gradient ID. Pass `tone?: 'up' | 'down' | 'flat'` (`hidden ? 'flat' : change?.direction ?? 'flat'`): soft `var(--ok)` gradient (16% → 0%) when `'up'`, soft `var(--danger)` gradient (14% → 0%) when `'down'`, soft `var(--text)` gradient (10% → 0%) when `'flat'` or hidden.
    - Tighten `.nw-plot` height from `150px` → `110px` on phone (`136px` on `.net-worth-desktop`) and keep `.nw-chart-readout` compact (`margin-top: 4px`), preserving touch/pointer scrubbing, crosshair, marker, right-hand gutter labels (`$515K` / `••••`), start/end dates, and keyboard arrow stepping.
  - **Assets & Debts tiles (`.nw-totals`):**
    - Keep the 2-column grid (`Assets` and `Debts`), slightly tighter padding (`9px 11px`).
    - In the Debts tile label: `const ratio = debtRatioLabel(day.assets, day.debts)` → render `<span>{ratio ? \`Debts · \${ratio}\` : 'Debts'}</span>`. Because `ratio` is a percentage with no `$`, it stays visible when `Hide amounts` is active (matching the Kind bar's percentages).
  - **Merged Asset Allocation Bar (inside `.nw-figure`, directly below `.nw-totals`):**
    - Render `<KindBar shares={day.shares} compact={!desktop} />` directly inside `<section className="card nw-figure">` instead of as a separate `<section className="card nw-bar-card">`.
    - Keep `.nw-bar` (`height: 8px; border-radius: 4px;`) with `<span key={s.kind} data-kind={s.kind} style={{ flexGrow: s.share }} />` and `.nw-key` as a compact wrapping flex row (`display: flex; flex-wrap: wrap; justify-content: space-between; gap: 6px 10px;`) using `kindShortLabel(s.kind)` on phone (with `aria-label={\`\${kindLabel(s.kind)} \${percent(s.share)}\`}`) and full `kindLabel(s.kind)` on desktop. Keep `.nw-key-share` class intact so existing tests/checks pass.
  - **`History starts` footer (`.nw-start-date-btn`):**
    - Remains the slim bottom row of `.nw-figure`, separated by `1px solid var(--divider)`, keeping `min-height: 44px` and opening `NetWorthStartDateSheet`.

### 3. Tappable Stale-Account Banner (`src/lib/netWorth.ts`, `src/screens/NetWorth.tsx`, `src/networth.css`)

Reference: red-tinted banner below hero card in both phones and Legend #3 in `./mockup.png`.

- **Pure helper (`staleBanner` in `src/lib/netWorth.ts`, zero DOM):**
  ```ts
  export type StaleBanner = {
    /** Number of open Accounts that are out_of_date or have no_balance. */
    count: number
    /** The primary Account to open when tapped (oldest stale / missing-balance first). */
    accountId: string
    /** Banner text: "Student loan out of date (2 mo)", "New loan has no balance yet", or "2 accounts need updating". */
    label: string
  }
  export function staleBanner(accounts: Account[], balances: Balance[], today: string): StaleBanner | null
  ```
  - Collect open accounts (`!isClosed(a, today)`) where `freshness(a, balances, today)` is `'out_of_date'` or `'no_balance'`.
  - Return `null` when empty.
  - Sort priority for picking `accountId` when multiple need updating:
    1. `'no_balance'` accounts first (or oldest `latest.date` ascending), tie-broken by `KINDS.indexOf(a.kind)` then `byAccountName`.
  - Label rules:
    - `count === 1`:
      - If `'no_balance'`: `` `${account.name.trim()} has no balance yet` ``
      - If `'out_of_date'`: compute `ageDays = dayDiff(fromISODate(latest.date), fromISODate(today))` and format age cleanly via pure helper `staleAge(ageDays)`:
        - `ageDays >= 365`: `${Math.round(ageDays / 365)} yr`
        - `ageDays >= 45`: `${Math.round(ageDays / 30)} mo`
        - else (`36..44` days): `${ageDays}d`
        - Label: `` `${account.name.trim()} out of date (${staleAge(ageDays)})` ``
    - `count >= 2`: `` `${count} accounts need updating` `` (matches `needsUpdatingLabel` wording).
  - Keep existing `needsUpdatingLabel` exported so no existing unit tests break.
- **Interactive banner UI (`src/screens/NetWorth.tsx`, `src/networth.css`):**
  - Replace `<p className="nw-needs-update">` with:
    ```tsx
    {stale && (
      <button type="button" className="nw-needs-update" onClick={() => setEditing({ id: stale.accountId })}>
        <span className="nw-needs-update-text">
          <ClockIcon size={15} strokeWidth={2.3} />
          <span>{stale.label}</span>
        </span>
        <span className="nw-needs-update-cta" aria-hidden="true">Update →</span>
      </button>
    )}
    ```
  - Styling: `display: flex; align-items: center; justify-content: space-between; gap: 10px; width: 100%; min-height: 44px; padding: 10px 14px; border-radius: 14px; background: var(--danger-bg); border: 1px solid color-mix(in srgb, var(--danger) 24%, transparent); color: var(--danger); font-size: 13px; font-weight: 800; text-align: left; cursor: pointer;`.
  - Accessible in both themes (`var(--danger)` on `var(--danger-bg)` passes WCAG AA in both Light `#b3261e` on `#fbeceb` and Dark `#ff7a6e` on `#3a1d1a`), and never relies on color alone (clock icon + explicit wording + `Update →`).

### 4. Per-Account 1M Deltas (`src/lib/netWorth.ts`, `src/screens/NetWorth.tsx`, `src/networth.css`)

Reference: Account rows in both phones and Legend #4 in `./mockup.png`.

- **Pure helpers (`src/lib/netWorth.ts`, zero DOM):**
  - Reuse calendar-month clamping (`monthsBefore(date, 1)` — export `monthsBefore` from `src/lib/dates.ts` or share it cleanly from `netWorthChart.ts` without circular imports; moving `monthsBefore` to `src/lib/dates.ts` keeps both `netWorth.ts` and `netWorthChart.ts` acyclic and clean).
  - Export:
    ```ts
    export type AccountDelta = {
      /** Signed balance change in dollars: latest.amount - prior.amount (whole-cent rounded). */
      amount: number
      /** Whether this movement improves Net worth (Asset up = 'good', Debt down = 'good', flat = 'flat'). */
      tone: 'good' | 'bad' | 'flat'
    }

    export function accountMonthlyDelta(
      account: Pick<Account, 'id' | 'kind' | 'closedOn'>,
      balances: Balance[],
      today: string,
    ): AccountDelta | null
    ```
  - Exact rules:
    1. If `isClosed(account, today)`, return `null`.
    2. Let `latest = balanceOn(account.id, balances, today)`. If `!latest`, return `null`.
    3. Let `cutoff = monthsBefore(today, 1)`. Let `prior = balanceOn(account.id, balances, cutoff)`.
    4. If `!prior` (account didn't exist 1 month ago) or `prior.id === latest.id` (no new balance recorded within the past month, e.g. stale `Student loan` or unchanged property estimate), return `null`.
    5. Compute `amount = Math.round((latest.amount - prior.amount) * 100) / 100`.
    6. Determine `tone`:
       - If `amount === 0`: `'flat'`
       - Else if `isDebt(account.kind)`: `amount < 0 ? 'good' : 'bad'` (paying down a Debt is favorable!)
       - Else (Asset): `amount > 0 ? 'good' : 'bad'`.
    7. Return `{ amount, tone }`.
  - Export `formatAccountDelta(delta: AccountDelta, hidden = false): string`:
    - When `hidden`: returns `` `${HIDDEN_AMOUNT} (1M)` `` (never includes `$` or sign/color leaks).
    - When `delta.amount === 0`: returns `'$0 (1M)'`.
    - Otherwise: `` `${delta.amount > 0 ? '+' : '-'}${formatMoney(Math.abs(delta.amount))} (1M)` ``.
- **Row layout (`AccountRowButton` in `src/screens/NetWorth.tsx`, `src/networth.css`):**
  - Wrap the right-side figures in `<span className="nw-row-figures">`:
    ```tsx
    <span className="nw-row-figures">
      <span className="nw-row-amount" data-empty={!balance}>
        {balance ? <Money amount={balance.amount} hidden={hidden} /> : '—'}
        {balance && isDebt(account.kind) && <span className="sr-only"> owed</span>}
      </span>
      {delta && (
        <span className="nw-row-delta" data-tone={hidden ? 'muted' : delta.tone}>
          {hidden ? (
            <>
              <span aria-hidden="true">{formatAccountDelta(delta, true)}</span>
              <span className="sr-only">1-month change hidden</span>
            </>
          ) : (
            formatAccountDelta(delta, false)
          )}
        </span>
      )}
    </span>
    ```
  - Keeping `.nw-row-amount` strictly holding `<Money />` (with `.nw-row-delta` as its sibling inside `.nw-row-figures`) preserves clean DOM separation and existing browser-check selectors (`.nw-row-amount` stays strictly `••••` or `'—'` when hidden).
  - CSS:
    - `.nw-row-figures { flex-shrink: 0; display: flex; flex-direction: column; align-items: flex-end; gap: 2px; font-variant-numeric: tabular-nums; }`
    - `.nw-row-delta { font-size: 12px; font-weight: 700; line-height: 1.15; }`
    - `.nw-row-delta[data-tone='good'] { color: var(--ok); }`
    - `.nw-row-delta[data-tone='bad'] { color: var(--danger); }`
    - `.nw-row-delta[data-tone='flat'], .nw-row-delta[data-tone='muted'] { color: var(--text-muted); }`

### 5. Web, iPhone & Desktop Parity

- No `import.meta.env.MODE` checks needed: `src/screens/NetWorth.tsx` and `src/networth.css` are shared cleanly across Web PWA, iPhone Capacitor build, and Desktop (`desktop={true}`).
- Keep all Net worth rule modules (`src/lib/netWorth.ts`, `src/lib/netWorthChart.ts`, `src/lib/dates.ts`) 100% pure (zero DOM or AWS imports) so MCP tools (`get_net_worth`, `record_balance`) and backend bundles stay unaffected.
- Verify no dollar amounts ever appear outside `NetWorth.tsx` (unchanged invariant) and zero `$` characters appear anywhere in `.net-worth` when `Hide amounts` is enabled.

## Testing Decisions

### Unit tests (Vitest, pure logic)

1. **`src/lib/dates.test.ts` (or `src/lib/netWorthChart.test.ts`):**
   - `monthsBefore`: handles year rollover (`2026-01-15` − 1 month = `2025-12-15`) and shorter month clamping (`2026-03-31` − 1 month = `2026-02-28`, leap year `2028-03-31` − 1 month = `2028-02-29`).
2. **`src/lib/netWorth.test.ts` & `src/lib/netWorthOutOfDate.test.ts`:**
   - `debtRatioLabel`: returns `'37% ratio'` for `$814,200` assets / `$301,720` debts; returns `null` when `assets === 0` or `debts === 0`.
   - `staleBanner`: returns `null` when all open accounts are current (ignoring Closed accounts); returns `{ count: 1, accountId, label: 'Student loan out of date (2 mo)' }` for 1 out-of-date account; formats `< 45` days as `'40d'` and `>= 365` days as `'1 yr'`; returns `'New loan has no balance yet'` for 1 missing-balance account; returns `{ count: 2, accountId: <oldest>, label: '2 accounts need updating' }` for 2+ stale accounts, picking missing-balance or oldest stale account as target.
   - `accountMonthlyDelta` & `formatAccountDelta`:
     - Asset increase → positive amount, `tone: 'good'`, `'+$2,180 (1M)'`.
     - Asset decrease → negative amount, `tone: 'bad'`, `'-$410 (1M)'`.
     - Debt decrease (paydown) → negative amount, `tone: 'good'`, `'-$620 (1M)'`.
     - Debt increase → positive amount, `tone: 'bad'`, `'+$300 (1M)'`.
     - Flat across two distinct balances → `amount: 0`, `tone: 'flat'`, `'$0 (1M)'`.
     - Stale account (`prior.id === latest.id`), single-balance account (`prior === undefined`), no-balance account, and Closed account → returns `null`.
     - `hidden = true` → returns `'•••• (1M)'` with zero `$`.
3. **`src/lib/netWorthChart.test.ts`:**
   - `heroChange`: verifies `'up'`, `'down'`, `'flat'`, `null`, missing percentage when starting from `<= 0`, year inclusion when prior year, and `hidden = true` masking amount to `••••` while preserving percentage and `since <date>`.

### Browser check & Visual verification

- Update `scripts/net-worth-browser-check.mjs` assertions to match the refined change line / stale banner / header CSV import button and add assertions for:
  - Debt ratio shown in Debts tile (and stays visible under `Hide amounts`).
  - Tapping the stale-account banner (`Student loan out of date (2 mo)`) immediately opens the `Student loan` `AccountSheet`.
  - Per-account 1M deltas appear on updated accounts, are omitted on stale `Student loan`, and mask to `•••• (1M)` (zero `$`) under `Hide amounts`.
  - `Import from Fidelity` header button triggers the CSV review sheet cleanly.
- Run `npm test`, `npm run lint`, `npm run build`, `npm run build:iphone`, and `node scripts/net-worth-browser-check.mjs` against `VITE_DEMO=1 npm run dev`.
- Visually compare Light & Dark modes at **375×812**, **390×844**, and **1280×900** directly against `./mockup.png`:
  - Confirm `"Net worth"` never wraps at 375px with all header buttons at 44×44px.
  - Confirm the first Account group (`Retirement`) is visible above the fold on 390×844.
  - Confirm `Hide amounts` shows zero `$` characters anywhere on the page or in sheets.

## Build Order

Three vertical issues under `issues/`, each independently deployable and verifiable:

1. **Header CSV import promotion & compact unified hero card** (`issues/01-header-import-and-compact-hero.md`): `UploadIcon`, phone `.nw-top-bar` (`< More` + `<SearchButton />`), header `Import from Fidelity` button, inline `3M | 1Y | All` switch, `heroChange` single-line directional indicator, tighter area-filled chart, `debtRatioLabel` on Debts tile, and merged `KindBar` inside `.nw-figure` (keeping `History starts` footer).
2. **Tappable stale-account banner** (`issues/02-tappable-stale-account-banner.md`, after 01): `staleBanner` + `staleAge` pure helpers and danger-tinted full-width interactive button jumping directly into `AccountSheet` for the oldest stale/missing-balance account.
3. **Per-account 1M deltas with Hide amounts masking** (`issues/03-account-monthly-deltas.md`, after 01): shared `monthsBefore`, `accountMonthlyDelta` + `formatAccountDelta` pure helpers (with favorable Debt paydown coloring), `.nw-row-figures` / `.nw-row-delta` UI, privacy masking (`•••• (1M)`), and browser-check coverage.

02 and 03 both depend only on 01 and can be built in either order (or in parallel).

## Out of Scope

- Changing the floating 7-tab `TabBar` (`src/components/TabBar.tsx`).
- Changing `AccountSheet`, `BalanceHistory`, `HoldingsList`, `FidelityReviewSheet`, or `NetWorthStartDateSheet`.
- Changing any Amplify backend, DynamoDB schema, `NetWorthSettings`, or MCP tools (`get_net_worth`, `record_balance`).
- Displaying dollar amounts anywhere outside `src/screens/NetWorth.tsx`.
