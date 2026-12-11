// Helpers for agent-published HTML briefings: making a page safe to show, the words in the lists, and how the
// Briefings screens order and group the list. A briefing's deck and read time are worked out in briefingPreview.ts.
import type { Briefing } from '../data/types'
import { addDays, monthDay, startOfDay, toISODate, weekdayShort } from './dates'

/** How long briefings are kept (KEEP_BRIEFING_DAYS in amplify/functions/cleanup/resource.ts). */
export const KEEP_DAYS = 3

/** Shared library heading and visibility of Mark all read. */
export function briefingSummary(list: Briefing[]) {
  const unread = list.filter((b) => !b.readAt).length
  const editions = list.length === 1 ? '1 edition' : `${list.length} editions`
  const text = `${editions} · ${unread ? `${unread} unread · ` : ''}Kept for ${KEEP_DAYS} days`
  return { unread, text }
}

/** What a briefing is about, chosen by the agent when it publishes (MCP `publish_briefing`). Add new ones here. */
export const BRIEFING_CATEGORIES = [
  { id: 'news', label: 'News' },
  { id: 'film', label: 'Film' },
  { id: 'social', label: 'Social' },
  { id: 'personal', label: 'Personal' },
] as const

export type BriefingCategory = (typeof BRIEFING_CATEGORIES)[number]['id']

export const isBriefingCategory = (value: string): value is BriefingCategory =>
  BRIEFING_CATEGORIES.some((c) => c.id === value)

/** "News", or undefined when the briefing has no known category. */
export const categoryLabel = (category: string | undefined) => BRIEFING_CATEGORIES.find((c) => c.id === category)?.label

/** Desktop: how many of the newest briefings show above the category tabs. */
export const LATEST_COUNT = 3

/** A category tab (desktop) or pill (phone), with how many unread briefings it holds. */
export type BriefingTab = { id: string; label: string; items: Briefing[]; unread: number }

/** All, then the fixed categories. Only the phone has a hero to omit from All and the dots. */
function categoryTabs(list: Briefing[], heroId?: string): BriefingTab[] {
  const isUnread = (b: Briefing) => !b.readAt && b.id !== heroId
  const tab = (id: string, label: string, items: Briefing[]): BriefingTab => ({
    id,
    label,
    items,
    unread: items.filter(isUnread).length,
  })
  return [
    tab(ALL.id, ALL.label, list.filter((b) => b.id !== heroId)),
    ...BRIEFING_CATEGORIES.map((c) => tab(c.id, c.label, list.filter((b) => b.category === c.id))),
  ]
}

/** Desktop Briefings: the newest few on top, then everything older in a tab per category (newest first). */
export function splitBriefings(list: Briefing[]): { latest: Briefing[]; tabs: BriefingTab[] } {
  const sorted = [...list].sort(newestFirst)
  return { latest: sorted.slice(0, LATEST_COUNT), tabs: categoryTabs(sorted.slice(LATEST_COUNT)) }
}

/**
 * The page may run its own inline scripts and load images and fonts, but can't fetch, post or frame anything.
 * Together with the iframe sandbox (no same origin) it can't reach the app or its sign-in.
 */
const CSP =
  "default-src 'none'; base-uri 'none'; form-action 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline' https:; img-src https: data:; font-src https: data:; media-src https: data:"

// <base target> sends every link to a new tab (the browser, or the linked app on a phone). In-page links like
// "#section" would then open a blank tab, so they scroll instead.
const HASH_LINKS = `document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href^="#"]');if(!a)return;e.preventDefault();var id=decodeURIComponent(a.getAttribute('href').slice(1));var el=id&&(document.getElementById(id)||document.getElementsByName(id)[0]);el?el.scrollIntoView({behavior:'smooth'}):window.scrollTo({top:0,behavior:'smooth'})})`

// iPhones enlarge a page's text when turned to landscape and, inside a frame, leave it enlarged after turning back.
// Keeping text at the size the page set stops both. It comes before the page's own styles, so a page can still
// choose otherwise.
const TEXT_SIZE = 'html{-webkit-text-size-adjust:100%;text-size-adjust:100%}'

const INJECT = `<meta http-equiv="Content-Security-Policy" content="${CSP}"><base target="_blank"><style>${TEXT_SIZE}</style><script>${HASH_LINKS}</script>`

/** The browser parses this trusted head before any agent HTML, including comments, templates and early scripts. */
export function prepareBriefing(html: string): string {
  // Leave the head open: the HTML parser ignores a repeated doctype/html/head opener, then the original </head>
  // (or the first body element in a fragment) closes it normally. Styles, titles and inline scripts keep working.
  // Searching for a head in untrusted HTML lets a comment/raw-text element swallow the policy, or scripts precede it.
  return `<!doctype html><html><head>${INJECT}${html}`
}

const fTime = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' })

/** "9:45 PM" */
export const briefingTime = (b: Briefing) => fTime.format(new Date(b.publishedAt))

/** "Today", "Yesterday" or "Mon, Oct 19" */
export function dayLabel(date: Date, now: Date): string {
  const day = toISODate(date)
  if (day === toISODate(now)) return 'Today'
  if (day === toISODate(addDays(startOfDay(now), -1))) return 'Yesterday'
  return `${weekdayShort(date)}, ${monthDay(date)}`
}

/** "News · Grokbot · 9:45 PM", with the day too when it isn't today (and no category when it has none). */
export function briefingMeta(b: Briefing, now: Date): string {
  const at = new Date(b.publishedAt)
  const day = dayLabel(at, now)
  const category = categoryLabel(b.category)
  return `${category ? `${category} · ` : ''}${b.source} · ${day === 'Today' ? '' : `${day}, `}${briefingTime(b)}`
}

/** Newest first, in groups by local day. */
export function groupBriefings(list: Briefing[], now: Date): { label: string; items: Briefing[] }[] {
  const groups: { label: string; items: Briefing[] }[] = []
  for (const b of [...list].sort(newestFirst)) {
    const label = dayLabel(new Date(b.publishedAt), now)
    const last = groups[groups.length - 1]
    if (last?.label === label) last.items.push(b)
    else groups.push({ label, items: [b] })
  }
  return groups
}

export const newestFirst = (a: Briefing, b: Briefing) => b.publishedAt.localeCompare(a.publishedAt)

/** The briefing the Briefings screen leads with: the newest unread one, else the newest, else none. */
export function featuredBriefing(list: Briefing[]): Briefing | null {
  const sorted = [...list].sort(newestFirst)
  return sorted.find((b) => !b.readAt) ?? sorted[0] ?? null
}

/**
 * Phone Briefings, under the hero card: All (everything but the hero, which sits just above), then the category tabs
 * with every briefing in them, the hero too, so a category never looks empty while it has one. Newest first. Unread
 * counts leave the hero out, so a dot only shows for unread briefings below it.
 */
export function briefingCategoryTabs(list: Briefing[], heroId?: string): BriefingTab[] {
  return categoryTabs([...list].sort(newestFirst), heroId)
}

/** All editions in the feed, including any without a recognized category. */
export const ALL = { id: 'all', label: 'All' } as const

/** The hero card's words: "Unread · News" (or "Latest · News" once read) and "Grokbot · Today, 7:00 AM". */
export function heroLabels(b: Briefing, now: Date): { status: string; byline: string } {
  const category = categoryLabel(b.category)
  const status = b.readAt ? 'Latest' : 'Unread'
  return {
    status: category ? `${status} · ${category}` : status,
    byline: `${b.source} · ${dayLabel(new Date(b.publishedAt), now)}, ${briefingTime(b)}`,
  }
}
