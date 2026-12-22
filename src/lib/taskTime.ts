// Due times and reminders for tasks. Pure (no DOM or AWS imports): shared by the app, the MCP tool and the notify
// function. Times are local wall-clock "HH:MM" (24-hour) in the app's timezone; dates are `YYYY-MM-DD`.

/** How a task reminds: not at all, some minutes before its due time (0 = at the time), or at a clock time that day. */
export type Reminder = { kind: 'none' } | { kind: 'before'; minutes: number } | { kind: 'at'; time: string }

/** The stored shape (Task.remindBefore / Task.remindAt): at most one is set. */
export type ReminderFields = { remindBefore?: number | null; remindAt?: string | null }

/** Lead times offered in the app; any whole number of minutes up to a week works through the MCP tool. */
export const REMIND_BEFORE_OPTIONS = [0, 5, 10, 15, 30, 60, 120, 1440]

/** Longest lead time accepted: a week. */
export const MAX_REMIND_BEFORE = 7 * 24 * 60

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/

/** "HH:MM" (24-hour), or undefined when it isn't one. */
export const cleanTime = (value: unknown): string | undefined =>
  typeof value === 'string' && TIME.test(value.trim()) ? value.trim() : undefined

const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

/** "5:30 PM", "9 AM" */
export function timeLabel(time: string): string {
  const minutes = toMinutes(time)
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`
}

/** "15 min before", "1 hour before", "The day before", "At the time" */
export function beforeLabel(minutes: number): string {
  if (minutes === 0) return 'At the time'
  if (minutes === 1440) return 'The day before'
  if (minutes % 1440 === 0) return `${minutes / 1440} days before`
  if (minutes % 60 === 0) return `${minutes / 60} hour${minutes === 60 ? '' : 's'} before`
  if (minutes > 60) return `${Math.floor(minutes / 60)} h ${minutes % 60} min before`
  return `${minutes} min before`
}

export function reminderOf(task: ReminderFields): Reminder {
  if (typeof task.remindBefore === 'number' && task.remindBefore >= 0)
    return { kind: 'before', minutes: task.remindBefore }
  const at = cleanTime(task.remindAt)
  return at ? { kind: 'at', time: at } : { kind: 'none' }
}

/** The fields to store for a reminder. A reminder needs a due date and time; without them there is none. */
export function reminderFields(
  reminder: Reminder,
  hasTime: boolean,
): { remindBefore: number | null; remindAt: string | null } {
  if (!hasTime || reminder.kind === 'none') return { remindBefore: null, remindAt: null }
  if (reminder.kind === 'before') return { remindBefore: reminder.minutes, remindAt: null }
  return { remindBefore: null, remindAt: reminder.time }
}

/** A reminder on a row, or null for none. The bell beside it says "at", so only a screen reader hears that. */
export function reminderParts(task: ReminderFields): { heard: string; shown: string } | null {
  const r = reminderOf(task)
  if (r.kind === 'none') return null
  return r.kind === 'at' ? { heard: 'At', shown: timeLabel(r.time) } : { heard: '', shown: beforeLabel(r.minutes) }
}

/** "15 min before", "At 4:30 PM", or '' for none. */
export function reminderLabel(task: ReminderFields): string {
  const parts = reminderParts(task)
  return parts ? [parts.heard, parts.shown].filter(Boolean).join(' ') : ''
}

/** Days since 1970-01-01 for a `YYYY-MM-DD`, ignoring time zones. */
const dayNumber = (date: string) =>
  Math.round(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) / 86_400_000)

/** A local wall-clock moment as one number (minutes since 1970-01-01 local midnight), for comparing and subtracting. */
export const wallMinutes = (date: string, minutes: number) => dayNumber(date) * 1440 + minutes

/**
 * When the reminder for a task is due, as local wall-clock minutes (see `wallMinutes`), or null when it has none.
 * "Before" counts back from the due time and may land on an earlier day.
 */
export function reminderMoment(task: { due?: string | null; dueTime?: string | null } & ReminderFields): number | null {
  const time = cleanTime(task.dueTime)
  if (!task.due || !time) return null
  const r = reminderOf(task)
  if (r.kind === 'before') return wallMinutes(task.due, toMinutes(time) - r.minutes)
  if (r.kind === 'at') return wallMinutes(task.due, toMinutes(r.time))
  return null
}

/** True when a task due today at a set time is past that time (`nowMinutes`: minutes since local midnight). */
export const pastDueTime = (dueTime: string | null | undefined, nowMinutes: number) => {
  const time = cleanTime(dueTime)
  return time !== undefined && toMinutes(time) < nowMinutes
}

/** The time and reminder to store alongside a due date: no time without a date, and no reminder without a time. */
export function timeFields(
  due: string | null | undefined,
  dueTime: string | null | undefined,
  reminder: ReminderFields,
): { dueTime: string | null; remindBefore: number | null; remindAt: string | null } {
  const time = (due && cleanTime(dueTime)) || null
  return { dueTime: time, ...reminderFields(reminderOf(reminder), time !== null) }
}
