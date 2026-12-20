import { dayDiff, fromISODate, isISODate, monthDay, weekdayShort } from './dates'

type WaitingFields = {
  done?: boolean | null
  waitingSince?: string | null
  waitingOn?: string | null
  followUp?: string | null
}

export const WAITING_ON_MAX = 60
export const NOT_WAITING = { waitingSince: undefined, waitingOn: undefined, followUp: undefined } as const
export const isWaiting = (task: WaitingFields) => !task.done && !!task.waitingSince
export const cleanWaitingOn = (raw: string | null | undefined) =>
  (raw ?? '').trim().replace(/\s+/g, ' ').slice(0, WAITING_ON_MAX).trim() || undefined

export const followUpOn = (task: WaitingFields, date: string, orEarlier = false) =>
  isWaiting(task) && !!task.followUp && (orEarlier ? task.followUp <= date : task.followUp === date)

export function waitingFor(since: string, now: Date): string {
  const days = dayDiff(new Date(since), now)
  return days <= 0 ? 'since today' : days === 1 ? 'since yesterday' : `${days} days`
}

export function waitingLabel(task: WaitingFields, now: Date): string {
  if (!task.waitingSince) return ''
  return `${task.waitingOn ? `Waiting on ${task.waitingOn}` : 'Waiting'} · ${waitingFor(task.waitingSince, now)}`
}

export function followUpLabel(followUp: string, now: Date): string {
  const day = fromISODate(followUp),
    diff = dayDiff(now, day)
  if (diff === 0) return 'Follow up today'
  if (diff === 1) return 'Follow up tomorrow'
  return diff < 0 ? `Follow up since ${monthDay(day)}` : `Follow up ${weekdayShort(day)}, ${monthDay(day)}`
}

export function waitingFields(
  waiting: { on?: string | null; followUp?: string | null } | null,
  current: { waitingSince?: string | null },
  nowIso: string,
): { waitingSince: string | null; waitingOn: string | null; followUp: string | null } {
  if (!waiting) return { waitingSince: null, waitingOn: null, followUp: null }
  return {
    waitingSince: current.waitingSince || nowIso,
    waitingOn: cleanWaitingOn(waiting.on) ?? null,
    followUp: waiting.followUp || null,
  }
}

export function waitingGroups<T extends WaitingFields>(tasks: T[], today: string): { name: string; items: T[] }[] {
  const waiting = tasks.filter(isWaiting)
  const since = (a: T, b: T) => (a.waitingSince ?? '').localeCompare(b.waitingSince ?? '')
  return [
    {
      name: 'Follow up',
      items: waiting
        .filter((t) => followUpOn(t, today, true))
        .sort((a, b) => (a.followUp ?? '').localeCompare(b.followUp ?? '') || since(a, b)),
    },
    { name: 'Waiting', items: waiting.filter((t) => !followUpOn(t, today, true)).sort(since) },
  ]
}

export function checkWaiting(
  waiting: { on?: string | null; followUp?: string | null } | null,
  current: { waitingSince?: string | null },
  now: Date,
): { waitingSince?: string; waitingOn?: string; followUp?: string } {
  if (waiting?.followUp && !isISODate(waiting.followUp)) throw new Error('Enter a valid follow-up date.')
  const w = waitingFields(waiting, current, now.toISOString())
  return {
    waitingSince: w.waitingSince ?? undefined,
    waitingOn: w.waitingOn ?? undefined,
    followUp: w.followUp ?? undefined,
  }
}
