# 03: More utility card (Notifications & Settings, inline Appearance, Calendar sync)

**Spec:** `.scratch/more-and-tabbar-redesign/spec.md` (section 3 & 4, stories 9 to 11). Visual reference: `.scratch/more-and-tabbar-redesign/mockup.png` (bottom 3-row card in both phones, Legend #4).

**What to build:** Add the 3-row bottom utility card to `src/screens/More.tsx` so Brandon can check push status and open `SettingsSheet`, toggle `Auto | Light | Dark` appearance in one tap, and view/trigger calendar sync directly from `More` without bouncing back to `Today`.

- **Wire props from `src/App.tsx` to `src/screens/More.tsx`:**
  - Pass `onOpenSettings={() => setSettingsOpen(true)}` and `sync={sync}` (already loaded in `App.tsx`) to `<More />`.
  - Keep phone `Today.tsx`'s Settings gear button untouched (out of scope to remove).
- **Row 1 — `Notifications & Settings` (`<button type="button" className="more-util-row" onClick={onOpenSettings}>`):**
  - Left label: `Notifications & Settings`.
  - Right value: live device push status read via existing `src/lib/push.ts` (`pushAvailable()`, `readPushState`, and `onPushStateChange`, which already delegate transparently between Web push and iPhone Apple push without adding any `import.meta.env.MODE` branch in `More.tsx`): shows `'Push on'` when `state === 'on'`, `'Push off'` when `state === 'off'`, or `'Settings'` while loading/unavailable, followed by `<ChevronRightIcon size={16} />`.
- **Row 2 — `Appearance` (inline 1-tap theme switch):**
  - Left label: `Appearance`.
  - Right control: compact `<div className="segmented three more-theme-seg" role="group" aria-label="Appearance">` with 3 buttons (`Auto`, `Light`, `Dark`) backed by `useThemePref()` and `setThemePref()` from `src/lib/theme.ts` (`system`, `light`, `dark`), using `::after` vertical hit-area expansion so each button has a ≥ 44px touch target while fitting cleanly on one row at 375px.
- **Row 3 — `Calendar sync` (`<button type="button" className="more-util-row" disabled={syncing} onClick={() => void syncNow()}>`):**
  - Left label: `Calendar sync`.
  - Right status: uses existing `useSyncNow(sync)` (`src/lib/useEvents.ts`) and `syncNowLabel(sync, now, { syncing, failed })` (`src/lib/events.ts`), rendering `<span className="sync-dot" data-tone={status.tone} aria-hidden="true" />` paired with concise sync text (e.g. `Synced 2m ago`, `Syncing…`, `Up to date`, or error text in `--danger`). Tapping triggers `syncNow()`.
  - Keep `<UpdateBanner />` (Web PWA) and `<BuildBanner />` (iPhone Capacitor) untouched in `App.tsx`—do not duplicate service-worker or native build polling inside `More.tsx` (preserves the Web build byte-for-byte isolation invariant).
- **Styling (`src/index.css`):**
  - Style `.more-util` as a standard `.card` (`overflow: hidden`) with `.more-util-row` rows (`min-height: 48px`, `border-top: 1px solid var(--divider)`, active press background `var(--press)` on buttons, full keyboard focus rings) using existing Light & Dark tokens.

**Infrastructure:** none.

**Blocked by:** 02

**Status:** done

- [x] `More.tsx` renders the 3-row `.more-util` card below the AWS dashboard card
- [x] `Notifications & Settings` reflects live device push state (`Push on` / `Push off` / `Settings`, updating when toggled in Settings) and opens `SettingsSheet`
- [x] `Appearance` renders a 1-tap `Auto | Light | Dark` segmented switch (`useThemePref` / `setThemePref`) that switches themes immediately and fits cleanly on one line at 375px with ≥ 44px touch height
- [x] `Calendar sync` displays live `syncNowLabel` status with `.sync-dot` and triggers `syncNow()` on tap without duplicating `UpdateBanner` / `BuildBanner` polling
- [x] Checked visually in demo mode (`VITE_DEMO=1`) at 375×812 and 390×844 in Light & Dark themes against `.scratch/more-and-tabbar-redesign/mockup.png`
- [x] `AGENTS.md` (More section) and `CHANGELOG.md` are updated as required
- [x] `npm test`, `npm run lint`, `npm run build`, and `npm run build:iphone` pass

## Comments

2026-12-06: done in PR #99 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/99).
