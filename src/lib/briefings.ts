// Helpers for agent-published HTML briefings: making a page safe to show, and grouping the list by day.
import type { Briefing } from '../data/types'
import { addDays, monthDay, startOfDay, toISODate, weekdayShort } from './dates'

/** How long briefings are kept (KEEP_BRIEFING_DAYS in amplify/functions/cleanup/resource.ts). */
export const KEEP_DAYS = 7

/**
 * The page may run its own inline scripts and load images and fonts, but can't fetch, post or frame anything.
 * Together with the iframe sandbox (no same origin) it can't reach the app or its sign-in.
 */
const CSP =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline' https:; img-src https: data:; font-src https: data:; media-src https: data:"

// <base target> sends every link to a new tab (the browser, or the linked app on a phone). In-page links like
// "#section" would then open a blank tab, so they scroll instead.
const HASH_LINKS = `document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href^="#"]');if(!a)return;e.preventDefault();var id=decodeURIComponent(a.getAttribute('href').slice(1));var el=id&&(document.getElementById(id)||document.getElementsByName(id)[0]);el?el.scrollIntoView({behavior:'smooth'}):window.scrollTo({top:0,behavior:'smooth'})})`

const INJECT = `<meta http-equiv="Content-Security-Policy" content="${CSP}"><base target="_blank"><script>${HASH_LINKS}</script>`

/** The briefing's HTML with the safety rules added at the top of <head>, ready for an iframe's srcdoc. */
export function prepareBriefing(html: string): string {
  const insert = (at: number, text: string) => html.slice(0, at) + text + html.slice(at)
  const head = /<head(\s[^>]*)?>/i.exec(html)
  if (head) return insert(head.index + head[0].length, INJECT)
  const root = /<html(\s[^>]*)?>/i.exec(html)
  if (root) return insert(root.index + root[0].length, `<head>${INJECT}</head>`)
  // Kept after the doctype, which must come first or the page renders in quirks mode.
  const doctype = /<!doctype[^>]*>/i.exec(html)
  if (doctype) return insert(doctype.index + doctype[0].length, INJECT)
  return INJECT + html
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

/** "Grokbot · 9:45 PM", with the day too when it isn't today. */
export function briefingMeta(b: Briefing, now: Date): string {
  const at = new Date(b.publishedAt)
  const day = dayLabel(at, now)
  return `${b.source} · ${day === 'Today' ? '' : `${day}, `}${briefingTime(b)}`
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
