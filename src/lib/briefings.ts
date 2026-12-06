// Helpers for agent-published HTML briefings: making a page safe to show, and grouping the list by day.
import type { Briefing } from '../data/types'
import { addDays, monthDay, startOfDay, toISODate, weekdayShort } from './dates'

/** How long briefings are kept (KEEP_BRIEFING_DAYS in amplify/functions/cleanup/resource.ts). */
export const KEEP_DAYS = 3

/** What a briefing is about, chosen by the agent when it publishes (MCP `publish_briefing`). Add new ones here. */
export const BRIEFING_CATEGORIES = [
  { id: 'news', label: 'News' },
  { id: 'film', label: 'Film' },
  { id: 'social', label: 'Social' },
  { id: 'personal', label: 'Personal' },
] as const

export type BriefingCategory = (typeof BRIEFING_CATEGORIES)[number]['id']

/** Briefings from before categories existed (or with one since removed) go under this tab. */
export const OTHER = { id: 'other', label: 'Other' } as const

export const isBriefingCategory = (value: string): value is BriefingCategory =>
  BRIEFING_CATEGORIES.some((c) => c.id === value)

/** "News", or undefined when the briefing has no known category. */
export const categoryLabel = (category: string | undefined) => BRIEFING_CATEGORIES.find((c) => c.id === category)?.label

/** How many of the newest briefings show above the category tabs. */
export const LATEST_COUNT = 3

export type BriefingTab = { id: string; label: string; items: Briefing[]; unread: number }

/**
 * The Briefings screen: the newest few on top, then everything older in a tab per category (newest first). Every
 * category gets a tab so the row of tabs stays put; Other only appears while it has something in it.
 */
export function splitBriefings(list: Briefing[]): { latest: Briefing[]; tabs: BriefingTab[] } {
  const sorted = [...list].sort(newestFirst)
  const rest = sorted.slice(LATEST_COUNT)
  const tab = (id: string, label: string, items: Briefing[]): BriefingTab => ({
    id,
    label,
    items,
    unread: items.filter((b) => !b.readAt).length,
  })
  const tabs = BRIEFING_CATEGORIES.map((c) =>
    tab(
      c.id,
      c.label,
      rest.filter((b) => b.category === c.id),
    ),
  )
  const other = rest.filter((b) => !b.category || !isBriefingCategory(b.category))
  if (other.length) tabs.push(tab(OTHER.id, OTHER.label, other))
  return { latest: sorted.slice(0, LATEST_COUNT), tabs }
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

/** What a list or the hero card can say about a briefing before it's opened, read from its saved page. */
export type BriefingPreview = {
  /** The opening prose as plain text, cut on a word to about 160 characters; '' when the page has none. */
  deck: string
  /** Minutes to read at about 220 words a minute (at least 1), or null under 20 words. */
  readMinutes: number | null
}

/** Previews are per page: a briefing republished under the same id (same agent and key) gets a new one. */
export const previewKey = (b: Briefing) => `${b.id}@${b.publishedAt}`

const WORDS_PER_MINUTE = 220
const DECK_LENGTH = 160
/** A cut on a word ending earlier than this cuts mid-word instead, so a deck isn't left short by one long word. */
const DECK_MIN = 100

/** The text, or its first 160 characters or so ending on a whole word and an ellipsis. */
function deckOf(text: string): string {
  if (text.length <= DECK_LENGTH) return text
  // Up to one character past the limit, so a word ending right at it is kept.
  const space = text.lastIndexOf(' ', DECK_LENGTH)
  const cut = text.slice(0, space > DECK_MIN ? space : DECK_LENGTH)
  return `${cut.replace(/[\s,;:]+$/, '')}…`
}
const MIN_WORDS = 20

// Parts of a page that aren't prose: their contents go too, not just the tags.
const NOT_PROSE = /<!--[\s\S]*?(?:-->|$)|<(head|style|script|noscript|svg)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi

// Tags that start a new line on the page, so the words either side of them stay apart. Other tags join up ("<b>Up</b>date").
const BLOCK_TAG =
  /<\/?(?:address|article|aside|blockquote|br|dd|details|div|dl|dt|figcaption|figure|footer|h[1-6]|header|hr|li|main|nav|ol|p|pre|section|summary|table|td|th|tr|ul)\b[^>]*>/gi

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  mdash: '—',
  ndash: '–',
  hellip: '…',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
  middot: '·',
  bull: '•',
}

/** "&amp;" → "&", "&#39;" → "'", "&#x2603;" → "☃"; unknown names stay as written. One pass, so "&amp;lt;" → "&lt;". */
function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (whole, name: string) => {
    if (name[0] === '#') {
      const code = name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10)
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole
    }
    return ENTITIES[name.toLowerCase()] ?? whole
  })
}

/** Markup to plain text with single spaces. */
const plainText = (html: string) =>
  decodeEntities(html.replace(BLOCK_TAG, ' ').replace(/<[^>]*>/g, ''))
    .replace(/\s+/g, ' ')
    .trim()

/** Letters and digits only, lower case: "Markets: Digest!" and "markets digest" are the same. */
const sameWords = (a: string, b: string) => {
  const key = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
  return key(a) === key(b)
}

// The first <h1> or <h2> on the page, with only markup before it.
const LEADING_HEADING = /^((?:\s|<[^>]*>)*)<(h[12])\b[^>]*>([\s\S]*?)<\/\2\s*>/i

/** A plain-text deck and read time from a briefing's HTML. Plain string work: nothing in the page runs. */
export function briefingPreview(html: string, title?: string): BriefingPreview {
  let body = html.replace(NOT_PROSE, ' ')
  const heading = LEADING_HEADING.exec(body)
  if (title && heading && sameWords(plainText(heading[3]), title)) body = heading[1] + ' ' + body.slice(heading[0].length)
  const text = plainText(body)
  const words = text.split(' ').filter(Boolean).length
  return {
    deck: deckOf(text),
    readMinutes: words >= MIN_WORDS ? Math.max(1, Math.round(words / WORDS_PER_MINUTE)) : null,
  }
}

/** The briefing the Briefings screen leads with: the newest unread one, else the newest, else none. */
export function featuredBriefing(list: Briefing[]): Briefing | null {
  const sorted = [...list].sort(newestFirst)
  return sorted.find((b) => !b.readAt) ?? sorted[0] ?? null
}

/** Which pill is picked under the Briefings screen's hero card. */
export type BriefingCategoryFilter = 'all' | BriefingCategory | typeof OTHER.id

export type BriefingCategoryTab = {
  id: BriefingCategoryFilter
  label: string
  items: Briefing[]
  unread: number
}

/**
 * The Briefings screen's pills under the hero card: All (everything but the hero, which sits just above), then a tab
 * per category with every briefing in it, the hero too, so a category never looks empty while it has one, and Other
 * only while something has no known category. Newest first. A tab's unread count leaves the hero out, so its dot only shows for unread briefings below the hero.
 */
export function briefingCategoryTabs(list: Briefing[], heroId?: string): BriefingCategoryTab[] {
  const sorted = [...list].sort(newestFirst)
  const tab = (id: BriefingCategoryFilter, label: string, items: Briefing[]): BriefingCategoryTab => ({
    id,
    label,
    items,
    unread: items.filter((b) => !b.readAt && b.id !== heroId).length,
  })
  const tabs = [
    tab(
      'all',
      'All',
      sorted.filter((b) => b.id !== heroId),
    ),
    ...BRIEFING_CATEGORIES.map((c) =>
      tab(
        c.id,
        c.label,
        sorted.filter((b) => b.category === c.id),
      ),
    ),
  ]
  const other = sorted.filter((b) => !b.category || !isBriefingCategory(b.category))
  if (other.length) tabs.push(tab(OTHER.id, OTHER.label, other))
  return tabs
}
