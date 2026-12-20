# Briefings

## Screens

- HTML pages agents publish (news digests and the like), a few a day, kept 3 days (`KEEP_BRIEFING_DAYS` in `amplify/functions/cleanup/resource.ts`, shown via `KEEP_DAYS` in `src/lib/briefings.ts`).
  - Both layouts use `briefingSummary` for the edition count, unread count and retention line.
- Each has a category the agent picks: News, Film, Social or Personal (`BRIEFING_CATEGORIES` in `src/lib/briefings.ts`, shared with the MCP tool; add new ones there).
  - Publishing requires one, so every briefing has a category; a briefing whose category is later removed from the list still shows under All or among the latest editions.
- Phone (redesign ticket 02): under the hero card (below), a sideways-scrolling single-pick pill strip (`BriefingCategoryPills` in `src/components/BriefingParts.tsx`, `.bf-cats`/`.bf-cat`, sharing the `.task-filters` chip rules; the picked one filled in `--ink`; All to Personal fit one line at 375px) of All, News, Film, Social and Personal (`briefingCategoryTabs(list, heroId)` in `src/lib/briefings.ts`, pure, tested; desktop calls it without a hero ID).
  - All (the default) is every briefing but the hero, so it isn't repeated; a category holds every briefing in it, the hero too, so it never looks empty while it has one; a pill's unread count leaves the hero out, so its dot (on pills not picked) only shows for unread briefings below the hero.
  - The picked pill's briefings show grouped by day (Today, Yesterday, "Mon, Oct 19"), with the category on rows only under All, or "No film briefings yet."; picking is in-memory, through `useBriefingTab`.
  - No strip or list with only one briefing (the hero shows it).
  - Phone rows (`BriefingRow`) show category artwork, metadata and an unread dot, the title, then one line of preview.
  - The local illustrations in `src/components/BriefingCover.tsx` match Radar (globe for News, reel for Film, conversation for Social, chart for Personal).
  - Older records with no known category omit the artwork.
- Phone feature (`BriefingHero` in `src/components/BriefingParts.tsx`): the newest unread briefing, else the newest (`featuredBriefing`).
  - Its 108px illustration sits above the category, author, day, time, read time, unread dot, title, deck and Read briefing arrow.
  - The deck and read time come from the briefing's own page, worked out on the device:
    - `useBriefingPreviews(briefings, load)` (`src/lib/useBriefingPreviews.ts`, run inside `useBriefings`, so previews last while the app is open and reach both screens as `api.previews`) runs `briefingPreview(html, title)` (`src/lib/briefingPreview.ts`, pure, tested: plain string work, so nothing in the page runs;
      - one pass from start to end, so its time grows only with the page's length even on hostile markup (a long run of unclosed tags);
      - a tag or comment left open at the end drops the rest, as in a browser;
      - titles, styles, scripts, noscript, templates, SVG and comments left out, with or without a closed head;
      - tags keep words apart except pure formatting (`b`, `em`, `strong`, `sup` …), so a row of links doesn't run together, and no space is left before closing punctuation;
      - a ">" inside a quoted attribute stays in the tag;
      - a leading `<h1>`/`<h2>` repeating the title skipped, ignoring case and punctuation;
      - entities decoded;
      - about 160 characters cut on a word with "…";
      - read time at 220 words a minute, none under 20 words) on each page `load` returns, one page at a time (the hero's first, then newest first; only pages without a preview), keyed by `previewKey` (`id@publishedAt`).
  - `load` reads the copy saved on the device and shares one request per page with the background prefetch, so previews add no requests; a page not loaded yet (or that fails) just has no deck or read time.
  - Demo pages (`mockBriefingHtml`) open with a prose paragraph so both show.
- Mobile: that list, with a full-screen reader with Back and Delete
- Desktop (`src/desktop/BriefingsDesktop.tsx`): at 900px and wider the left column lists all editions newest first by day with titles, categories, times and unread dots.
  - The category menu filters the entire list, including the newest, without changing what is open or marking matches read.
  - The count shows matches out of the total.
  - The current row stays in the list and keeps keyboard focus on activation.
  - The right reader opens the selected edition automatically, defaulting to the newest.
  - A small category illustration, source, time, available read length and Delete sit above the sandboxed page.
  - The region and frame carry the title even if the page has no heading.
- Mark all read (redesign ticket 03): while any briefing is unread, a `Mark all read` pill sits beside Search in the phone header (`.bf-mark-all`, 32px on `--chip`, its touch area stretched to 44px with `::after`) and a `pill` button in the desktop header (`.dt-head`).
  - One tap marks every unread briefing read (`markAllRead` on `BriefingsApi`; demo mode stamps them in memory), which clears the row dots, the category tab dots, the hero's unread dot (the screen reader label changes to Latest), the "N unread" line and the Briefings dot on the tab bar or sidebar, and the button goes.
  - Each read goes the same offline-safe way as opening it (`readAllLocally`, see Offline below)

## Storage, reader, feed and offline

- Stored in the database, not S3: `Briefing` (title, source, publishedAt, readAt, replaceKey, category) for the list and live updates, and `BriefingBody` (same id, `html`) fetched only when opened, which keeps subscription messages under AppSync's 240 KB cap.
  - DynamoDB's 400 KB item limit is why `publish_briefing` caps pages at 350 KB.
- Shown in a sandboxed iframe (`src/components/BriefingFrame.tsx`): `srcdoc`, `sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"` (no same-origin, so no access to the app or its tokens).
  - `prepareBriefing` prefixes a trusted head/CSP before all agent HTML, with `<base target="_blank">`, a fragment-link handler and a `text-size-adjust: 100%` rule (`TEXT_SIZE`: iPhones enlarge a framed page's text in landscape and leave it enlarged back in portrait; the page's own styles can override it).
  - Fetches, frames, external scripts and forms are blocked; HTTPS images/fonts/media remain supported.
  - Never find the policy insertion point with a regex over agent HTML, add same-origin, or use a blob URL.
  - The host CSP permits inline scripts to preserve inherited srcdoc interactivity.
- The iframe's `color-scheme` follows the app theme, so pages using `prefers-color-scheme` match it.
- Keeping the list current (`src/lib/briefingFeed.ts`, pure, tested; wired in `useBriefings`): Briefings don't use `observeQuery`.
  - A live message sent while the connection was down is never re-sent, a failed first read made `observeQuery` hand back an empty "complete" list, and an error ended it until the next resume.
  - `useBriefings` subscribes to create, update and delete itself and reads the whole list (`listAll`, so a read with errors throws) at start, on every return to the app however short (`visibilitychange`), and every 60 seconds while the app is showing and online (`REFRESH_MS`; none while hidden).
  - Each complete read replaces what the feed holds, with the messages heard during it and in the 10 seconds before it (`RECENT_MS`, since a read can lag a write) applied over it; a message older than the row a read returned (`updatedAt`) is ignored, and a read that finishes after a later one is dropped.
  - A failed read keeps the list and is tried again after 2 s, doubling up to a minute (`retryDelay`); a subscription error subscribes again on the same delays.
  - `received` in `briefingSync.ts` returns the same state for a list that says nothing new, so the minute reads don't redraw the screen, and still sends a held read again.
  - Other live lists still use `observeQuery` and reload only on resume.
- Offline: `src/lib/briefingCache.ts` saves pages in Cache Storage (`cc-briefings`) and the list in localStorage; `useBriefings` prefetches kept pages.
  - Reads and deletes (`src/lib/briefingSync.ts`, pure, tested): opening a briefing marks it read at once (Mark all read does the same for every unread one not being deleted, `readAllLocally`, each sent as its own `Briefing.update`); a read the server hasn't taken (offline) stays read, is saved on the device (`cc-briefings-reads`) and is sent again with the next server list, and only if that list shows the same `publishedAt` (a republished briefing keeps its id); failed reads are retried quietly, not reported.
  - Delete hides it, deletes the `Briefing` row and then its `BriefingBody` (a page left behind is removed by cleanup); if the row can't be deleted it comes back with the red save-error message.
  - The saved list and pages follow the reads and deletes, keeping a briefing until the server has deleted it (`briefingsToSave`).
  - With nothing saved and no list, the screen says it's offline or couldn't load (`emptyBriefingsText`) instead of Loading.
  - Cache operations carry a session generation so logout/auth loss invalidates late work.
  - Settings > Account > Sign out clears saved pages (and the saved tasks/brief/events, `dataCache.ts`), unsubscribes push and clears badges/notifications; transient network failures preserve offline reading.
- Notification "new briefing" (Settings toggle, off by default) opens `/?briefing=<id>`; `src/lib/openFromNotification.ts` handles it at launch and via a service-worker message when the app is already open.
