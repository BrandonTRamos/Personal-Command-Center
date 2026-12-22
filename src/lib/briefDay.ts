import type { Decision, Summary } from '../data/types'
import { toISODate } from './dates'

type Item = { date: string; snoozedUntil?: string | null; completedAt?: string | null }

function dayBefore(day: string): string {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - 1)
  return d.toISOString().slice(0, 10)
}

export const briefDayFilter = (day: string) => ({
  or: [{ date: { eq: day } }, { snoozedUntil: { ge: `${dayBefore(day)}T00:00:00.000Z` } }],
})
export const onBriefDay = (item: Item, day: string, localDate: (iso: string) => string) =>
  item.date === day || (Boolean(item.snoozedUntil) && localDate(item.snoozedUntil!) === day)
export const showingNow = (item: Item, now: string) =>
  !item.completedAt && (!item.snoozedUntil || item.snoozedUntil <= now)
export const doneOnBriefDay = (items: Item[], day: string, localDate: (iso: string) => string) =>
  items.filter((item) => onBriefDay(item, day, localDate) && Boolean(item.completedAt)).length
export const decisionCleanupFilter = (now: number, keepDays: number) => ({
  createdAt: { lt: new Date(now - keepDays * 86_400_000).toISOString() },
})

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
    if (
      (state.status === 'answered' || state.status === 'dismissed') &&
      new Date(state.at).toDateString() === now.toDateString()
    ) {
      next = Math.min(next, new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime())
    }
    next = Math.min(next, state.next ?? Infinity)
    if (state.status === 'pending') {
      const cutoff = state.next - 60 * 60_000
      if (cutoff > now.getTime()) next = Math.min(next, cutoff)
    }
  }
  return next
}

/** What needs Brandon and the updates that don't, each oldest first. A question always needs him. */
export function briefForToday(items: Summary[], questions: Decision[], now: Date) {
  const day = toISODate(now),
    at = now.toISOString(),
    localDate = (iso: string) => toISODate(new Date(iso))
  const oldestFirst = (a: Summary | Decision, b: Summary | Decision) =>
    (a.createdAt ?? '').localeCompare(b.createdAt ?? '')
  const showing = items.filter((s) => onBriefDay(s, day, localDate) && showingNow(s, at))
  const brief = [
    ...showing.filter((s) => s.kind !== 'update'),
    ...questions.filter((q) => decisionState(q, now).status === 'pending'),
  ].sort(oldestFirst)
  const updates = showing.filter((s) => s.kind === 'update').sort(oldestFirst)
  const resolvedToday = questions.filter((q) => {
    const r = q.answeredAt ?? q.dismissedAt
    return r && localDate(r) === day
  })
  return { brief, updates, doneCount: doneOnBriefDay(items, day, localDate) + resolvedToday.length }
}

export function reconcileDecisions(current: Decision[], incoming: Decision[]) {
  const rows = new Map(current.map((q) => [q.id, q]))
  for (const q of incoming) {
    const old = rows.get(q.id)
    if (!old || Date.parse(q.createdAt) > Date.parse(old.createdAt)) rows.set(q.id, q)
    else if (q.createdAt === old.createdAt) {
      const change = (q.revision ?? 0) - (old.revision ?? 0)
      if (change > 0 || (change === 0 && q.expired)) rows.set(q.id, q)
    }
  }
  return [...rows.values()]
}
