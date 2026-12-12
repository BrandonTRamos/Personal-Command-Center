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

// Retry protection is measured from server creation, independent of resolution or brief day.
export function decisionCleanupFilter(now: number, keepDays: number) {
  return { createdAt: { lt: new Date(now - keepDays * 86_400_000).toISOString() } }
}

/** Activity is when the state took effect, even if the first read comes much later. */
export function decisionState(question: Decision, now: Date) {
  if (question.answeredAt) return { status: 'answered', at: Date.parse(question.answeredAt) } as const
  if (question.dismissedAt) return { status: 'dismissed', at: Date.parse(question.dismissedAt) } as const
  const deadline = Date.parse(question.expiresAt)
  if (question.expired || !(deadline > now.getTime())) return { status: 'expired', at: deadline } as const
  const changed = Date.parse(question.updatedAt ?? question.createdAt)
  const wake = question.snoozedUntil ? Date.parse(question.snoozedUntil) : 0
  if (wake > now.getTime()) return { status: 'snoozed', at: changed, next: Math.min(deadline, wake) } as const
  return { status: 'pending', at: Math.max(changed, wake), next: deadline } as const
}

export function nextDecisionChange(questions: Decision[], now: Date) {
  let next = Infinity
  for (const question of questions) {
    const state = decisionState(question, now)
    if (state.status === 'answered' || state.status === 'dismissed') {
      // The done count changes at local midnight, even on a 23- or 25-hour day.
      if (new Date(state.at).toDateString() === now.toDateString()) {
        next = Math.min(next, new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime())
      }
    }
    next = Math.min(next, state.next ?? Infinity)
    // The shortest Snooze option disappears an hour before the deadline.
    if (state.status === 'pending') {
      const cutoff = state.next - 60 * 60_000
      if (cutoff > now.getTime()) next = Math.min(next, cutoff)
    }
  }
  return next
}

/** Only ordinary items belong to one particular brief day. */
export function briefForToday(items: Summary[], questions: Decision[], now: Date) {
  const day = toISODate(now)
  const at = now.toISOString()
  const localDate = (iso: string) => toISODate(new Date(iso))
  const brief = [
    ...items.filter(s => onBriefDay(s, day, localDate) && showingNow(s, at)),
    ...questions.filter(q => decisionState(q, now).status === 'pending'),
  ].sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''))
  const resolvedToday = questions.filter(q => {
    const resolved = q.answeredAt ?? q.dismissedAt
    return resolved && localDate(resolved) === day
  })
  return { brief, doneCount: doneOnBriefDay(items, day, localDate) + resolvedToday.length }
}

/** A late page may omit a new question. IDs can be reused after retention, with a new creation time. */
export function reconcileDecisions(current: Decision[], incoming: Decision[]) {
  const rows = new Map(current.map(q => [q.id, q]))
  for (const q of incoming) {
    const old = rows.get(q.id)
    if (!old || Date.parse(q.createdAt) > Date.parse(old.createdAt)) {
      rows.set(q.id, q)
    } else if (q.createdAt === old.createdAt) {
      const change = (q.revision ?? 0) - (old.revision ?? 0)
      if (change > 0 || (change === 0 && q.expired)) rows.set(q.id, q)
    }
  }
  return [...rows.values()]
}
