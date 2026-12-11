import type { CalendarEvent, Task } from '../data/types'
import { addDays, dayDiff, monthDay, startOfDay, toISODate, weekdayShort } from './dates'
import { isOverdue, sortTasks } from './tasks'
import { followUpOn, isWaiting } from './waiting'

// The day the events and tasks on Today show: today by default, or another day the user swiped or stepped to.

/** The day `offset` days from today. */
export const shownDay = (now: Date, offset: number) => addDays(startOfDay(now), offset)

/** "Today", "Tomorrow", "Yesterday", else "Mon, Oct 26". */
export function dayTitle(day: Date, now: Date): string {
  const diff = dayDiff(now, day)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  if (diff === -1) return 'Yesterday'
  return `${weekdayShort(day)}, ${monthDay(day)}`
}

/** The day inside a sentence: "today", "tomorrow", "yesterday", "on Mon, Oct 26". */
export function dayPhrase(day: Date, now: Date): string {
  const title = dayTitle(day, now)
  return Math.abs(dayDiff(now, day)) <= 1 ? title.toLowerCase() : `on ${title}`
}

/** A day's events by start time. Today leaves out the ones that have ended (all-day events stay). */
export function eventsOn(events: CalendarEvent[], day: Date, now: Date): CalendarEvent[] {
  const key = toISODate(day)
  const today = dayDiff(now, day) === 0
  const minutesNow = now.getHours() * 60 + now.getMinutes()
  return events
    .filter((e) => e.date === key && (!today || e.allDay || e.end > minutesNow))
    .sort((a, b) => a.start - b.start)
}

/**
 * Open tasks due on the day, and waiting ones to follow up then. Today also includes overdue tasks and follow-ups.
 * Other waiting tasks are left out: there's nothing to do until someone gets back.
 */
export function tasksOn(tasks: Task[], day: Date, now: Date): Task[] {
  const key = toISODate(day)
  const today = dayDiff(now, day) === 0
  return tasks.filter((t) =>
    isWaiting(t) ? followUpOn(t, key, today) : !t.done && !!t.due && (today ? t.due <= key : t.due === key),
  )
}

/** Count only dated completions already loaded for the day shown alongside this queue. */
export function dayProgress(tasks: Task[], day: Date, now: Date) {
  const shown = sortTasks(tasksOn(tasks, day, now))
  const key = toISODate(day)
  const done = tasks.filter((task) => task.done && task.doneAt === key).length
  const overdue = shown.filter((task) => isOverdue(task, now)).length
  return { shown, done, overdue, total: done + shown.length }
}

export type DayStepperPill = { label: string; offset: number; active: boolean }
export type DayStepperModel = {
  /** A previous-day button before the chosen day's pill, or null for none. */
  prevOffset: number | null
  /** A next-day button after the pills, or null for none. */
  nextOffset: number | null
  pills: DayStepperPill[]
}

/** The Day Stepper above Today's cards: Today and the shown day as pills, plus arrows to step past them. */
export function dayStepperModel(now: Date, offset: number): DayStepperModel {
  const day = shownDay(now, offset)
  const byDate = `${weekdayShort(day)} · ${monthDay(day)}`
  if (offset >= 2) {
    return {
      prevOffset: offset - 1,
      nextOffset: offset + 1,
      pills: [
        { label: 'Today', offset: 0, active: false },
        { label: byDate, offset, active: true },
      ],
    }
  }
  if (offset < 0) {
    return {
      prevOffset: offset - 1,
      // From yesterday, the Today pill is the step forward.
      nextOffset: offset < -1 ? offset + 1 : null,
      pills: [
        { label: offset === -1 ? `Yesterday · ${weekdayShort(day)}` : byDate, offset, active: true },
        { label: 'Today', offset: 0, active: false },
      ],
    }
  }
  const tomorrow = shownDay(now, 1)
  return {
    prevOffset: null,
    nextOffset: offset + 1,
    pills: [
      { label: 'Today', offset: 0, active: offset === 0 },
      { label: `Tomorrow · ${weekdayShort(tomorrow)}`, offset: 1, active: offset === 1 },
    ],
  }
}
