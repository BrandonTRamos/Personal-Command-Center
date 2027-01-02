# Briefings

Agents publish HTML editions. Retain for three days (`KEEP_BRIEFING_DAYS` in `amplify/functions/cleanup/resource.ts`, `KEEP_DAYS` in `src/lib/briefings.ts`). Both layouts use `briefingSummary` for totals, unread count and retention.

## Categories and phone list

- Require a category from `BRIEFING_CATEGORIES` in `src/lib/briefings.ts`, shared with MCP. Keep editions with retired categories in All or latest.
- Phone `BriefingCategoryPills` in `src/components/BriefingParts.tsx` uses one horizontally scrolling selection below the hero. Keep pill widths stable as unread dots disappear and give the selected fill its own layer on iPhone. Fit All through Personal at 375px.
- `briefingCategoryTabs(list, heroId)` excludes the hero from All and unread counts, but includes it in its category. Show unread dots only on unselected pills. Desktop omits heroId.
- `useBriefingTab` keeps selection in memory, default All. Group rows by day, label categories under All only and name the category in empty results. Hide list and strip for a single edition.
- `BriefingRow` limits `.bf-snippet` to one line in `src/index.css`. Use local `src/components/BriefingCover.tsx` artwork for known categories only.

## Featured briefing and preview extraction

- `BriefingHero` in `src/components/BriefingParts.tsx` shows newest unread, falling back to newest (`featuredBriefing`). Put the 108px illustration above details.
- `useBriefingPreviews` in `src/lib/useBriefingPreviews.ts` runs inside `useBriefings`. Both screens share `api.previews` while open, keyed by `previewKey` (id and publishedAt). Process missing previews one at a time, hero first then newest.
- `load` reads saved pages and shares one request per page with prefetch. Missing or failed loads leave deck and time blank. Demo `mockBriefingHtml` starts with prose.
- `briefingPreview(html, title)` in `src/lib/briefingPreview.ts` is a single linear string pass, even on hostile markup. Never execute the page.
- Drop the rest after an unclosed tag or comment. Respect quoted > inside attributes. Skip titles, styles, scripts, noscript, templates, SVG and comments even without a closed head.
- Decode entities and separate words across tags except formatting like bold, emphasis and superscript. Preserve punctuation spacing. Skip a leading h1/h2 repeating the title ignoring case and punctuation.
- Cut at a word around 160 characters with an ellipsis. Estimate 220 words per minute. Hide time below 20 words.

## Desktop reader and list

- Phone opens a full-screen reader with Back and Delete. At 900px+ `src/desktop/BriefingsDesktop.tsx` lists editions by day newest first, showing titles, categories, times and unread dots.
- Filter the whole list, showing matches out of total. Filtering leaves the open edition and read status alone. Keep keyboard focus and the selected row in the list.
- Default the right pane to newest. Above the sandbox show category illustration, source, time, read length if known and Delete. Name region and frame with the edition title even without a page heading.

## Mark all read

- Show only with unread editions. On phone put the action beside Search (`src/screens/Briefings.tsx`, 32px `--chip` pill, 44px target via `::after` on `.bf-mark-all` in `src/index.css`). Desktop uses `.dt-head` in `src/desktop/BriefingsDesktop.tsx`.
- `markAllRead` on `BriefingsApi` in `src/lib/useBriefings.ts` applies `readAllLocally` in `src/lib/briefingSync.ts`. Each pending read follows the offline path below. Demo marks rows in memory.
- Clear dots on rows, categories, hero and navigation, the unread count and the action. The hero’s accessible label becomes Latest (`heroLabels` in `src/lib/briefings.ts`).

## Storage and publish limits

- Store metadata (`Briefing`) and HTML (`BriefingBody`) under the same ID in separate database models (`amplify/data/resource.ts`). Keep only metadata in the live list for AppSync's 240 KB cap.
- Load bodies separately, including preview and offline prefetch (`src/lib/useBriefings.ts`). `publish_briefing` caps pages at 350 KB for DynamoDB's 400 KB item limit.

## Reader sandbox and CSP

- `src/components/BriefingFrame.tsx` uses `srcdoc` and `sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"`. Never add same-origin or use blob URLs.
- `prepareBriefing` prefixes a trusted head and CSP before all agent HTML. Never locate insertion by regex on untrusted markup.
- Include `<base target="_blank">`, fragment handling and `text-size-adjust: 100%` (`TEXT_SIZE`, page-overridable) to prevent persistent landscape enlargement on iPhone.
- Block fetches, frames, external scripts and forms. Support HTTPS images, fonts and media. Host CSP permits inline scripts for inherited srcdoc interactivity. Keep iframe `color-scheme` in sync with the app. See `docs/security.md`.

## Live feed and retries

- `src/lib/briefingFeed.ts` and `useBriefings` manage their own subscriptions because dropped messages never replay and `observeQuery` could report a failed read as complete or stop after errors.
- Subscribe to create/update/delete. Read the whole list through `listAll` at start, on every visible return (`visibilitychange`) and every 60 seconds visible and online (`REFRESH_MS`). Throw on read errors.
- Replace with each complete read, replaying messages received during it and in the previous 10 seconds (`RECENT_MS`). Compare `updatedAt` to reject older messages. Drop reads overtaken by newer ones.
- Preserve the list on failure. Retry reads and subscriptions after two seconds doubling to one minute (`retryDelay`). `received` in `briefingSync.ts` reuses unchanged state while still resending held reads.

## Offline reads, deletes and notifications

- `src/lib/briefingCache.ts` saves pages in Cache Storage (`cc-briefings`) and list in localStorage. Prefetch retained pages.
- `src/lib/briefingSync.ts` marks read immediately. Mark all read skips pending deletes and sends individual `Briefing.update` calls. Persist unconfirmed reads in `cc-briefings-reads`. Retry silently on the next server list only for the same `publishedAt` because republication can reuse an ID.
- Delete hides immediately, removes metadata then body. Restore with a red error on metadata failure. Cleanup handles orphan bodies. `briefingsToSave` reflects local reads and deletes until confirmed.
- Without list or saved copy, `emptyBriefingsText` distinguishes offline and failed loads from loading. Preserve offline access through temporary network failures.
- Invalidate late cache operations by session generation on logout or auth loss. Sign-out clears pages and private `dataCache.ts` lists, push subscription, badges and notifications.
- New briefing alerts default off. `src/lib/openFromNotification.ts` handles `/?briefing=<id>` at launch or via service-worker message.
