import type { Briefing } from '../data/types'
import { clockTime, addDays, monthDay, startOfDay, toISODate, weekdayShort } from './dates'

export const KEEP_DAYS = 3
export const LATEST_COUNT = 3
export const ALL = { id: 'all', label: 'All' } as const
export const BRIEFING_CATEGORIES = [
  { id: 'news', label: 'News' }, { id: 'film', label: 'Film' }, { id: 'social', label: 'Social' }, { id: 'personal', label: 'Personal' },
] as const
export type BriefingCategory = (typeof BRIEFING_CATEGORIES)[number]['id']
export type BriefingTab = { id: string; label: string; items: Briefing[]; unread: number }

export const isBriefingCategory = (value: string): value is BriefingCategory => BRIEFING_CATEGORIES.some((c) => c.id === value)
export const categoryLabel = (category: string | undefined) => BRIEFING_CATEGORIES.find((c) => c.id === category)?.label
export const newestFirst = (a: Briefing, b: Briefing) => b.publishedAt.localeCompare(a.publishedAt)
export const briefingTime = (b: Briefing) => clockTime(new Date(b.publishedAt))

export function briefingSummary(list: Briefing[]) {
  const unread = list.filter((b) => !b.readAt).length
  const editions = list.length === 1 ? '1 edition' : `${list.length} editions`
  return { unread, text: `${editions} · ${unread ? `${unread} unread · ` : ''}Kept for ${KEEP_DAYS} days` }
}

function categoryTabs(list: Briefing[], heroId?: string): BriefingTab[] {
  const tab = (id: string, label: string, items: Briefing[]): BriefingTab => ({ id, label, items, unread: items.filter((b) => !b.readAt && b.id !== heroId).length })
  return [
    tab(ALL.id, ALL.label, list.filter((b) => b.id !== heroId)),
    ...BRIEFING_CATEGORIES.map((c) => tab(c.id, c.label, list.filter((b) => b.category === c.id))),
  ]
}

export function splitBriefings(list: Briefing[]): { latest: Briefing[]; tabs: BriefingTab[] } {
  const sorted = [...list].sort(newestFirst)
  return { latest: sorted.slice(0, LATEST_COUNT), tabs: categoryTabs(sorted.slice(LATEST_COUNT)) }
}

const CSP = "default-src 'none'; base-uri 'none'; form-action 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline' https:; img-src https: data:; font-src https: data:; media-src https: data:"
const HASH_LINKS = `document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href^="#"]');if(!a)return;e.preventDefault();var id=decodeURIComponent(a.getAttribute('href').slice(1));var el=id&&(document.getElementById(id)||document.getElementsByName(id)[0]);el?el.scrollIntoView({behavior:'smooth'}):window.scrollTo({top:0,behavior:'smooth'})})`
const TEXT_SIZE = 'html{-webkit-text-size-adjust:100%;text-size-adjust:100%}'
const INJECT = `<meta http-equiv="Content-Security-Policy" content="${CSP}"><base target="_blank"><style>${TEXT_SIZE}</style><script>${HASH_LINKS}</script>`

// Prepend trusted head before any untrusted HTML so comments/scripts cannot bypass CSP.
export const prepareBriefing = (html: string) => `<!doctype html><html><head>${INJECT}${html}`

export function dayLabel(date: Date, now: Date): string {
  const day = toISODate(date)
  if (day === toISODate(now)) return 'Today'
  if (day === toISODate(addDays(startOfDay(now), -1))) return 'Yesterday'
  return `${weekdayShort(date)}, ${monthDay(date)}`
}

export function briefingMeta(b: Briefing, now: Date): string {
  const day = dayLabel(new Date(b.publishedAt), now), category = categoryLabel(b.category)
  return `${category ? `${category} · ` : ''}${b.source} · ${day === 'Today' ? '' : `${day}, `}${briefingTime(b)}`
}

export function groupBriefings(list: Briefing[], now: Date): { label: string; items: Briefing[] }[] {
  const groups: { label: string; items: Briefing[] }[] = []
  for (const b of [...list].sort(newestFirst)) {
    const label = dayLabel(new Date(b.publishedAt), now), last = groups[groups.length - 1]
    if (last?.label === label) last.items.push(b)
    else groups.push({ label, items: [b] })
  }
  return groups
}

export function featuredBriefing(list: Briefing[]): Briefing | null {
  const sorted = [...list].sort(newestFirst)
  return sorted.find((b) => !b.readAt) ?? sorted[0] ?? null
}

export const briefingCategoryTabs = (list: Briefing[], heroId?: string): BriefingTab[] => categoryTabs([...list].sort(newestFirst), heroId)

export function heroLabels(b: Briefing, now: Date): { status: string; byline: string } {
  const category = categoryLabel(b.category), status = b.readAt ? 'Latest' : 'Unread'
  return {
    status: category ? `${status} · ${category}` : status,
    byline: `${b.source} · ${dayLabel(new Date(b.publishedAt), now)}, ${briefingTime(b)}`,
  }
}
