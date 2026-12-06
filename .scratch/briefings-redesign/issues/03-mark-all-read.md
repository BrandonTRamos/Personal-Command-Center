# 03: One-tap "Mark all read" (phone and desktop, offline-safe)

**Spec:** `.scratch/briefings-redesign/spec.md` (sections 2 and 3, story 6). Visual reference: `.scratch/briefings-redesign/mockup.png` (Light phone header `Mark all read` pill vs. Dark phone hidden at 0 unread, Legend #4). Target UI files: `src/lib/briefingSync.ts`, `src/lib/useBriefings.ts`, `src/screens/Briefings.tsx`, `src/desktop/BriefingsDesktop.tsx`, `src/index.css`.

**What to build:** Add an offline-safe `readAllLocally` state transition in `src/lib/briefingSync.ts`, expose `markAllRead()` on `BriefingsApi`, and wire a `"Mark all read"` header button on phone `Briefings.tsx` (and desktop `BriefingsDesktop.tsx`) whenever `unread > 0`.

- **Pure sync helper (`src/lib/briefingSync.ts` — zero DOM / zero AWS imports):**
  - Export `readAllLocally(s: BriefingSync, readAt: string): BriefingSync`: marks every briefing in `s.base` that is unread (`!b.readAt`), not already pending read (`!pendingRead(s, b)`), and not in `s.deleting` as `{ readAt, publishedAt: b.publishedAt, status: 'waiting' }` in `s.reads`. Returns `s` unchanged when nothing is unread.
  - Because `useBackendBriefings` already persists `readsToSave(state)` to `localStorage` and dispatches `Briefing.update({ id, readAt })` for every `'waiting'` entry via `readsToSend(state)`, marking all read works immediately offline and syncs cleanly on reconnect.
- **Hook API (`src/lib/useBriefings.ts`):**
  - Add `markAllRead: () => void` to `BriefingsApi`.
  - In `useLocalBriefings`: sets `readAt = new Date().toISOString()` on every unread briefing in `items`.
  - In `useBackendBriefings`: calls `setState((s) => readAllLocally(s, new Date().toISOString()))` when `isBriefingSession(session)`.
- **Header action UI (`src/screens/Briefings.tsx`, `src/desktop/BriefingsDesktop.tsx`, `src/index.css`):**
  - On phone `Briefings.tsx`: in `.screen-top-actions` beside `<SearchButton />`, render `{unread > 0 && <button type="button" className="bf-mark-all" onClick={api.markAllRead}>Mark all read</button>}` (`height: 32px; padding: 0 12px; border-radius: 999px; background: var(--chip); color: var(--text); font-size: 12px; font-weight: 700;` with `::after { inset: -6px 0; }` for ≥ 44px touch height).
  - On desktop `BriefingsDesktop.tsx`: render `{unread > 0 && <button type="button" className="btn ghost bf-mark-all-dt" onClick={api.markAllRead}>Mark all read</button>}` in `.dt-head`.
  - Verify tapping `Mark all read` clears all unread dots on rows, category pills, the hero card (`Unread` → `Latest`), the header subtitle (`2 unread · Kept for 3 days` → `Kept for 3 days`), and the bottom `TabBar`'s `Briefings` dot, and hides the button cleanly.

**Infrastructure:** none.

**Blocked by:** 01

**Status:** done

- [x] `readAllLocally` in `src/lib/briefingSync.ts` marks all unread non-deleting briefings `'waiting'`, skips already-read/pending/deleting items, and integrates with `readsToSend`/`readsToSave`, with unit tests in `src/lib/briefingSync.test.ts`
- [x] `BriefingsApi.markAllRead` works in both demo mode (`useLocalBriefings`) and live backend mode (`useBackendBriefings`)
- [x] `Mark all read` renders in phone `Briefings.tsx` (beside `<SearchButton />`, fitting cleanly at 375px with ≥ 44px touch height) and desktop `BriefingsDesktop.tsx` whenever `unread > 0`, and disappears immediately at 0 unread
- [x] Tapping `Mark all read` clears unread dots across rows, category pills, hero card, and the bottom `TabBar`'s `Briefings` tab
- [x] Checked visually in demo mode (`VITE_DEMO=1`) at 375×812, 390×844, and 1280×900 in Light & Dark themes against `.scratch/briefings-redesign/mockup.png`
- [x] `AGENTS.md` (Briefings section) and `CHANGELOG.md` are updated as required
- [x] `npm test`, `npm run lint`, `npm run build`, and `npm run build:iphone` pass

## Comments

2026-12-06: Done in PR #103 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/103).
