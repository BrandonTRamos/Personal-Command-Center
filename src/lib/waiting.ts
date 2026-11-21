// "Waiting on": a task that's started but waiting on someone else. Pure (no DOM or AWS imports): shared by the app,
// the MCP tool and the notify function.
//
// A task is open, waiting or done. Waiting is open plus `waitingSince` (when it started), with an optional `waitingOn`
// (who) and `followUp` (a day to chase it). Going back to open clears all three; completing keeps them, so unchecking
// a task returns it to waiting. A waiting task isn't due-able: it leaves Today and Upcoming, never counts as overdue
// and its due-time reminder is paused, until its follow-up day, when it shows on Today again and a push goes out.

import { dayDiff, fromISODate, isISODate, monthDay, weekdayShort } from './dates'

type WaitingFields = {
  done?: boolean | null
  waitingSince?: string | null
  waitingOn?: string | null
  followUp?: string | null
}

/** Longest "waiting on" text; the MCP tool enforces the same. */
export const WAITING_ON_MAX = 60

/** Waiting on someone: not done, and put in waiting. */
/** Every Waiting on field, cleared: open, not waiting. */
export const NOT_WAITING = { waitingSince: undefined, waitingOn: undefined, followUp: undefined } as const
export const isWaiting = (task: WaitingFields) => !task.done && !!task.waitingSince

/** Typed "waiting on" text tidied up: trimmed, single spaces, at most 60 characters. Empty means unsaid. */
export const cleanWaitingOn = (raw: string | null | undefined): string | undefined =>
  (raw ?? '').trim().replace(/\s+/g, ' ').slice(0, WAITING_ON_MAX).trim() || undefined

/** A waiting task whose follow-up day is `date` (`YYYY-MM-DD`) or, with `orEarlier`, has passed by then. */
export function followUpOn(task: WaitingFields, date: string, orEarlier = false): boolean {
  if (!isWaiting(task) || !task.followUp) return false
  return orEarlier ? task.followUp <= date : task.followUp === date
}

/** How long it's been waiting: "since today", "since yesterday", "3 days". */
export function waitingFor(since: string, now: Date): string {
  const days = dayDiff(new Date(since), now)
  if (days <= 0) return 'since today'
  if (days === 1) return 'since yesterday'
  return `${days} days`
}

/** "Waiting on Mike · 3 days", or "Waiting · since today" when nobody's named. */
export function waitingLabel(task: WaitingFields, now: Date): string {
  if (!task.waitingSince) return ''
  const who = task.waitingOn ? `Waiting on ${task.waitingOn}` : 'Waiting'
  return `${who} · ${waitingFor(task.waitingSince, now)}`
}

/** "Follow up today", "Follow up tomorrow", "Follow up Mon, Oct 26", or "Follow up since Oct 20" once past. */
export function followUpLabel(followUp: string, now: Date): string {
  const day = fromISODate(followUp)
  const diff = dayDiff(now, day)
  if (diff === 0) return 'Follow up today'
  if (diff === 1) return 'Follow up tomorrow'
  if (diff < 0) return `Follow up since ${monthDay(day)}`
  return `Follow up ${weekdayShort(day)}, ${monthDay(day)}`
}

/**
 * The fields to store for a waiting state (null = open). Staying in waiting keeps its start; going into it starts now
 * (`nowIso`). A follow-up day needs waiting.
 */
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

/**
 * The Waiting tab's groups: "Follow up" (follow-up day reached, earliest first), then "Waiting" (longest waiting
 * first). Only waiting tasks are included.
 */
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

/**
 * `waitingFields` as a write (cleared fields undefined), refusing a follow-up day that isn't a real `YYYY-MM-DD` date.
 * For writes that check their input (House Jobs, agents).
 */
export function checkWaiting(
  waiting: { on?: string | null; followUp?: string | null } | null,
  current: { waitingSince?: string | null },
  now: Date,
): { waitingSince?: string; waitingOn?: string; followUp?: string } {
  if (waiting?.followUp && !isISODate(waiting.followUp)) throw new Error('Enter a valid follow-up date.')
  const w = waitingFields(waiting, current, now.toISOString())
  return { waitingSince: w.waitingSince ?? undefined, waitingOn: w.waitingOn ?? undefined, followUp: w.followUp ?? undefined }
}
