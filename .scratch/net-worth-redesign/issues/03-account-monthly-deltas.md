# 03: Per-account 1M deltas with Hide amounts masking

**Spec:** `.scratch/net-worth-redesign/spec.md` (section 4, stories 9 to 11). Visual reference: `.scratch/net-worth-redesign/mockup.png` (Light Retirement rows, Dark Debt rows with Hide amounts ON, Legend #4).

**What to build:** Compute each open Account's 1-month balance change and render it cleanly below the row's current balance (`+$2,180 (1M)` for Assets up, `-$620 (1M)` in `--ok` green for Debt paydown), omitting it on stale/single-balance accounts and masking it to `•••• (1M)` (zero `$`, neutral color) when `Hide amounts` is active.

- **Shared `monthsBefore` helper (`src/lib/dates.ts`, `src/lib/netWorthChart.ts`):**
  - Export `monthsBefore(date: string, months: number): string` from `src/lib/dates.ts` (clamping to the end of shorter months, e.g. `2026-03-31` − 1m = `2026-02-28`, leap year `2028-03-31` − 1m = `2028-02-29`) and import it in `src/lib/netWorthChart.ts` and `src/lib/netWorth.ts` so both stay acyclic and pure (zero DOM).
- **Pure 1M delta helpers (`src/lib/netWorth.ts`):**
  - Export `AccountDelta` (`{ amount: number; tone: 'good' | 'bad' | 'flat' }`), `accountMonthlyDelta(account, balances, today): AccountDelta | null`, and `formatAccountDelta(delta, hidden = false): string`.
  - `accountMonthlyDelta`: returns `null` if the Account is closed (`isClosed`), has no current balance (`latest = balanceOn(account.id, balances, today)`), has no balance on or before `monthsBefore(today, 1)` (`prior`), or `prior.id === latest.id` (no new balance recorded in the last month, such as stale `Student loan`). Otherwise computes `amount = Math.round((latest.amount - prior.amount) * 100) / 100` and `tone`: `'flat'` when `0`, for Debts (`isDebt(account.kind)`) `amount < 0 ? 'good' : 'bad'` (debt paydown is favorable), and for Assets `amount > 0 ? 'good' : 'bad'`.
  - `formatAccountDelta`: when `hidden` is true returns `` `${HIDDEN_AMOUNT} (1M)` `` (no `$`, no sign leak); when `amount === 0` returns `'$0 (1M)'`; otherwise `` `${amount > 0 ? '+' : '-'}${formatMoney(Math.abs(amount))} (1M)` ``.
- **Row layout & privacy (`src/screens/NetWorth.tsx`, `src/networth.css`):**
  - In `AccountRowButton`, wrap `.nw-row-amount` and optional `.nw-row-delta` in a right-aligned flex column `.nw-row-figures` (`align-items: flex-end; gap: 2px; font-variant-numeric: tabular-nums`), keeping `.nw-row-amount` strictly holding `<Money />` or `'—'` (plus sr-only `owed`) so existing DOM semantics and selectors stay intact.
  - Render `.nw-row-delta` with `data-tone={hidden ? 'muted' : delta.tone}` (`--ok` for `'good'`, `--danger` for `'bad'`, `--text-muted` for `'flat'` / `'muted'`); when `hidden`, wrap the visible `•••• (1M)` in `aria-hidden="true"` alongside `<span className="sr-only">1-month change hidden</span>`.
  - Ensure Closed account rows never render a 1M delta.

**Infrastructure:** none.

**Blocked by:** 01

**Status:** done

- [x] `monthsBefore` is shared from `src/lib/dates.ts` with unit tests covering year boundaries and shorter/leap-year month clamping
- [x] `accountMonthlyDelta` and `formatAccountDelta` in `src/lib/netWorth.ts` cover Asset gain (`good`), Asset drop (`bad`), Debt paydown (`good`), Debt increase (`bad`), flat (`$0 (1M)`), stale/single-balance/closed (`null`), and `hidden = true` (`•••• (1M)` with zero `$`), with unit tests in `src/lib/netWorth.test.ts`
- [x] `AccountRowButton` renders `.nw-row-delta` beneath `.nw-row-amount` inside `.nw-row-figures` without altering `.nw-row-amount`'s text content
- [x] Under `Hide amounts`, every visible delta masks to `•••• (1M)` in muted ink with screen-reader text `"1-month change hidden"` and zero `$` characters anywhere on `.net-worth`
- [x] `scripts/net-worth-browser-check.mjs` verifies 1M deltas appear on updated accounts (e.g. `401k`, `Mortgage`), are omitted on stale `Student loan`, and mask cleanly under `Hide amounts`
- [x] Checked visually in demo mode (`VITE_DEMO=1`) at 375×812, 390×844, and 1280×900 in Light & Dark themes against `.scratch/net-worth-redesign/mockup.png`
- [x] `AGENTS.md` (Net worth section) and `CHANGELOG.md` are updated as required
- [x] `npm test`, `npm run lint`, `npm run build`, and `npm run build:iphone` pass

## Comments

2026-12-06: Built in PR #97 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/97).
