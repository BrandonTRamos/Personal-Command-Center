# 01: 5-tab mobile TabBar and Back to More navigation for Notes and House

**Spec:** `.scratch/more-and-tabbar-redesign/spec.md` (section 1, stories 1 to 4). Visual reference: `.scratch/more-and-tabbar-redesign/mockup.png` (5-tab bar in both phones, Legends #1 and #2; original concept `.scratch/more-and-tabbar-redesign/concept.png`).

**What to build:** Narrow the phone floating `TabBar` from 7 tabs to 5 (`Today | Calendar | Tasks | Briefings | More`)—keeping `Briefings` in the bottom bar and moving `Notes` and `House` under `More`—and wire `< More` back navigation onto phone `Notes.tsx` and `House.tsx` without touching the desktop sidebar.

- **5-tab `MOBILE_TABS` (`src/components/tabs.ts`, `src/index.css`):**
  - Keep `Tab`, `Page`, and desktop `TABS` (`Today, Calendar, Tasks, House, Briefings`) completely unchanged.
  - Narrow `MobileTab` to `'today' | 'calendar' | 'tasks' | 'briefings' | 'more'` and `MOBILE_TABS` to `[...PRIMARY_TABS, BRIEFINGS_TAB, { id: 'more', label: 'More', Icon: MoreIcon }]`.
  - Update `.tab` in `src/index.css` from `font-size: 10px; letter-spacing: -0.1px;` to `font-size: 11px; letter-spacing: 0;` (now ~71px per tab at 375px, +44% wider tap targets, zero clipping) and verify `.tab-dot` positioning looks balanced across 5 tabs.
- **Mobile routing & dot placement (`src/App.tsx`):**
  - Map all five `More` destinations onto the `more` tab: `const tab: MobileTab = page === 'aws' || page === 'orders' || page === 'netWorth' || page === 'notes' || page === 'house' ? 'more' : page`.
  - Update `<TabBar active={tab} onChange={(next) => goTo(next)} dots={{ briefings: unreadBriefings, more: research.length > 0 }} />` so `Briefings` keeps its unread dot and `More` shows a dot whenever Notes has unseen research/answers.
  - Pass `onBack={() => goTo('more')}` to phone `<Notes ... />` and phone `<House ... />` (desktop `DesktopApp.tsx` omits `onBack`).
  - Expand `More`'s `onNavigate` prop type to `'notes' | 'house' | 'orders' | 'netWorth' | 'aws'` and add `Notes` and `House` buttons to `More.tsx` (retaining `.more-link` on every destination so existing browser checks keep working; ticket 02 upgrades the layout to the live Bento hub).
- **`< More` back button on phone `Notes.tsx` and `House.tsx`:**
  - Add optional `onBack?: () => void` to both components' `Props`.
  - When `!desktop && onBack`, render the standard `< More` back button (`.more-back` with `<ChevronLeftIcon size={20} /> More`, `aria-label="Back to More"`, min-height `44px`), keeping `<SearchButton />` cleanly aligned at top-right without crowding the title or `+` button at 375px.
  - Verify deep links into `Notes` (Today's research pill, research push notification, global Search) and `House` (booked push notification, global Search) all keep `More` highlighted in `TabBar` and return to `More` via `< More` or tapping the `More` tab.
- **Scope guardrails:** Keep `Briefings` in the bottom bar (per Brandon's explicit override of `./concept.png`) and leave `DesktopApp.tsx` sidebar navigation untouched.

**Infrastructure:** none.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] `MobileTab` and `MOBILE_TABS` in `src/components/tabs.ts` contain exactly 5 phone tabs (`Today`, `Calendar`, `Tasks`, `Briefings`, `More`), while desktop `TABS` stays unchanged
- [x] `.tab` in `src/index.css` uses `11px` labels with zero clipping at 375px width
- [x] `src/App.tsx` maps `notes`, `house`, `orders`, `netWorth`, and `aws` to the `more` tab, keeps `dots.briefings = unreadBriefings`, and moves the unseen-research dot to `dots.more = research.length > 0`
- [x] Phone `Notes.tsx` and `House.tsx` display `< More` (`onBack={() => goTo('more')}`) and return cleanly to `More`; tapping the `More` tab while inside `Notes` or `House` also returns to `More`
- [x] `More.tsx` exposes all 5 destinations (`Notes`, `House`, `Orders`, `Net worth`, `AWS dashboard`) with `.more-link` intact
- [x] Checked visually in demo mode (`VITE_DEMO=1`) at 375×812, 390×844, and 1280×900 in Light & Dark themes against `.scratch/more-and-tabbar-redesign/mockup.png`
- [x] `AGENTS.md` (Screens / TabBar section) and `CHANGELOG.md` are updated as required
- [x] `npm test`, `npm run lint`, `npm run build`, and `npm run build:iphone` pass

## Comments

2026-12-06: done in PR #99 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/99).
