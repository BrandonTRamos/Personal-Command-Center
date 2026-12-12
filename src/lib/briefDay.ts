// Which brief items belong on a day's brief. Shared by the app, the MCP endpoint and the notify function, so no DOM
// or AWS imports.
import type { Decision, Summary } from '../data/types'
import { toISODate } from './dates'

type Item = { date: string; snoozedUntil?: string | null; completedAt?: string | null }

/** One day before `day` (`YYYY-MM-DD`). */
function dayBefore(day: string): string {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - 1)
  return d.toISOString().slice(0, 10)
}

/**
 * List filter for a day's brief: items written for it, plus anything snoozed until roughly then (a superset whatever
 * the timezone; narrow it with onBriefDay).
 */
export function briefDayFilter(day: string) {
  return { or: [{ date: { eq: day } }, { snoozedUntil: { ge: `${dayBefore(day)}T00:00:00.000Z` } }] }
}

/**
 * Whether an item is on `day`'s brief: written for that day, or snoozed until a time on that day (a snoozed item
 * moves to the day it comes back). `localDate` turns an ISO time into the local `YYYY-MM-DD`.
 */
export function onBriefDay(item: Item, day: string, localDate: (iso: string) => string): boolean {
  return item.date === day || (Boolean(item.snoozedUntil) && localDate(item.snoozedUntil!) === day)
}

/** Whether it's showing right now: not checked off, and not snoozed past `now` (ISO). */
export const showingNow = (item: Item, now: string) => !item.completedAt && (!item.snoozedUntil || item.snoozedUntil <= now)

/** How many items on `day`'s brief have been cleared (checked off or made into a task). */
export function doneOnBriefDay(items: Item[], day: string, localDate: (iso: string) => string): number {
  return items.filter((item) => onBriefDay(item, day, localDate) && Boolean(item.completedAt)).length
}

export const pendingDecision = (question: Decision, now: Date) =>
  !question.answeredAt && !question.dismissedAt && Date.parse(question.expiresAt) > now.getTime()
  && (!question.snoozedUntil || Date.parse(question.snoozedUntil) <= now.getTime())

/** Only ordinary items belong to one particular brief day. */
export function briefForToday(items: Summary[], questions: Decision[], now: Date) {
  const day = toISODate(now)
  const at = now.toISOString()
  const localDate = (iso: string) => toISODate(new Date(iso))
  const brief = [
    ...items.filter(s => onBriefDay(s, day, localDate) && showingNow(s, at)),
    ...questions.filter(q => pendingDecision(q, now)),
  ].sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''))
  const answers = questions.filter(q => q.answeredAt && localDate(q.answeredAt) === day)
  return { brief, doneCount: doneOnBriefDay(items, day, localDate) + answers.length }
}
