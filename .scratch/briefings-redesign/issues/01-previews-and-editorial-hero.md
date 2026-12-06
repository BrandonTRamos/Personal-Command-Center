# 01: Client-side preview extraction and Editorial Hero card

**Spec:** `.scratch/briefings-redesign/spec.md` (sections 1, 2, and 3, stories 1 and 2). Visual reference: `.scratch/briefings-redesign/mockup.png` (Editorial hero card in both phones, Legends #1 and #2; original concept `.scratch/briefings-redesign/concept.png`). Target UI files: `src/screens/Briefings.tsx`, `src/components/BriefingParts.tsx`, `src/lib/briefings.ts`, `src/lib/useBriefings.ts`, `src/index.css`.

**What to build:** Extract a plain-text preview deck and ~220 wpm read-time estimate purely client-side from already-prefetched briefing HTML (`briefingCache`), and render an Editorial Hero card (`BriefingHero`) featuring the newest unread briefing (or newest overall when all read) at the top of phone `src/screens/Briefings.tsx`.

- **Pure helpers (`src/lib/briefings.ts` — zero DOM / zero AWS imports):**
  - Keep all existing exports (`splitBriefings`, `KEEP_DAYS`, `BRIEFING_CATEGORIES`, `prepareBriefing`, `groupBriefings`, etc.) intact for `BriefingsDesktop.tsx` and existing tests.
  - Export `BriefingPreview` (`{ deck: string; readMinutes: number | null }`), `briefingPreview(html: string, title?: string): BriefingPreview`, and `featuredBriefing(list: Briefing[]): Briefing | null`.
  - `briefingPreview`: strips `<head>`, `<style>`, `<script>`, `<noscript>`, `<svg>`, and HTML comments without executing scripts; skips a leading `<h1>`/`<h2>` duplicating `title` (ignoring case/whitespace/punctuation); converts block endings/`<br>` to spaces, strips tags, decodes common/numeric HTML entities, and collapses whitespace; computes `readMinutes = words >= 20 ? Math.max(1, Math.round(words / 220)) : null`; builds `deck` trimmed cleanly on a word boundary to ~160 chars (`…` if cut, `''` if no prose).
  - `featuredBriefing`: sorts newest-first (`newestFirst`), picks the newest unread briefing (`!b.readAt`), else the newest briefing overall, else `null` when empty.
- **Preview loader hook (`useBriefingPreviews` in `src/lib/useBriefings.ts` or `src/lib/useBriefingPreviews.ts`):**
  - Accepts `(briefings: Briefing[], load: (b: Briefing) => Promise<string>)` and returns `ReadonlyMap<string, BriefingPreview>` keyed by `${b.id}@${b.publishedAt}`.
  - Calls existing `load(b)` (already deduplicated against Cache Storage and in-memory `pages` by `loadBriefingPage`, zero extra DynamoDB reads), silently ignoring failures and stale/unmounted resolutions.
- **Editorial Hero card (`BriefingHero` in `src/components/BriefingParts.tsx`, wired in `src/screens/Briefings.tsx`, styled in `src/index.css`):**
  - Renders `<button type="button" className="bf-hero" data-unread={!hero.readAt} onClick={() => onOpen(hero.id)}>` using the app's dark-radar tokens (`--brief-bg`, `--brief-border`, `--brief-text`, `--brief-label`, `--brief-action`, `--brief-rule`).
  - Top bar: unread shows orange/accent dot + `Unread · <Category>` (or `Unread`) in `var(--brief-action)`; read shows `Latest · <Category>` in `var(--brief-label)`; right side shows `{preview.readMinutes} min read` when available.
  - Headline (`18px` bold), optional 2-line clamped `deck` (`13px`, `var(--brief-label)`), and footer separated by `var(--brief-rule)` with `<SparkIcon size={12} /> {source} · {day}, {time}` on left and `Read →` on right.
- **Scope guardrails:** Keep `KEEP_DAYS` truthful (`Kept for 3 days`), leave the 5-tab `TabBar` (`Briefings` active) and `BriefingReader.tsx` / `BriefingFrame.tsx` untouched, and make zero backend or schema changes.

**Infrastructure:** none.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] `briefingPreview` and `featuredBriefing` in `src/lib/briefings.ts` handle HTML stripping, entity decoding, duplicate-heading suppression, word-boundary truncation, read-time calculation, and unread-first hero selection, with unit tests in `src/lib/briefings.test.ts`
- [x] `useBriefingPreviews` derives previews from existing `api.load` cache without extra network fetches or errors when a page fails to load
- [x] `BriefingHero` in `src/components/BriefingParts.tsx` renders on phone `src/screens/Briefings.tsx` using dark-radar tokens in both Light and Dark themes, shows `Unread` vs `Latest` states cleanly, and opens `BriefingReader` on tap
- [x] Header subtitle keeps honest `Kept for 3 days` (`KEEP_DAYS`) and 5-tab `TabBar` stays untouched
- [x] Checked visually in demo mode (`VITE_DEMO=1`) at 375×812 and 390×844 in Light & Dark themes against `.scratch/briefings-redesign/mockup.png`
- [x] `AGENTS.md` (Briefings section) and `CHANGELOG.md` are updated as required
- [x] `npm test`, `npm run lint`, `npm run build`, and `npm run build:iphone` pass

## Comments

2026-12-06: Done in PR #103 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/103).
