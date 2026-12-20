import type { CalendarEvent, Task } from '../data/types'
import { addDays, dayDiff, monthDay, startOfDay, toISODate, weekdayShort } from './dates'
import { isOverdue, sortTasks } from './tasks'
import { followUpOn, isWaiting } from './waiting'

export const shownDay = (now: Date, offset: number) => addDays(startOfDay(now), offset)

export function dayTitle(day: Date, now: Date): string {
  const diff = dayDiff(now, day)
  return diff === 0
    ? 'Today'
    : diff === 1
      ? 'Tomorrow'
      : diff === -1
        ? 'Yesterday'
        : `${weekdayShort(day)}, ${monthDay(day)}`
}

export function dayPhrase(day: Date, now: Date): string {
  const title = dayTitle(day, now)
  return Math.abs(dayDiff(now, day)) <= 1 ? title.toLowerCase() : `on ${title}`
}

export function eventsOn(events: CalendarEvent[], day: Date, now: Date): CalendarEvent[] {
  const key = toISODate(day),
    today = dayDiff(now, day) === 0,
    minutesNow = now.getHours() * 60 + now.getMinutes()
  return events
    .filter((e) => e.date === key && (!today || e.allDay || e.end > minutesNow))
    .sort((a, b) => a.start - b.start)
}

export function tasksOn(tasks: Task[], day: Date, now: Date): Task[] {
  const key = toISODate(day),
    today = dayDiff(now, day) === 0
  return tasks.filter((t) =>
    isWaiting(t) ? followUpOn(t, key, today) : !t.done && !!t.due && (today ? t.due <= key : t.due === key),
  )
}

export function dayProgress(tasks: Task[], day: Date, now: Date) {
  const shown = sortTasks(tasksOn(tasks, day, now)),
    key = toISODate(day)
  const done = tasks.filter((task) => task.done && task.doneAt === key).length
  return { shown, done, overdue: shown.filter((task) => isOverdue(task, now)).length, total: done + shown.length }
}

export type DayStepperPill = { label: string; offset: number; active: boolean }
export type DayStepperModel = { prevOffset: number | null; nextOffset: number | null; pills: DayStepperPill[] }

export function dayStepperModel(now: Date, offset: number): DayStepperModel {
  const day = shownDay(now, offset),
    byDate = `${weekdayShort(day)} · ${monthDay(day)}`
  if (offset >= 2)
    return {
      prevOffset: offset - 1,
      nextOffset: offset + 1,
      pills: [
        { label: 'Today', offset: 0, active: false },
        { label: byDate, offset, active: true },
      ],
    }
  if (offset < 0)
    return {
      prevOffset: offset - 1,
      nextOffset: offset < -1 ? offset + 1 : null,
      pills: [
        { label: offset === -1 ? `Yesterday · ${weekdayShort(day)}` : byDate, offset, active: true },
        { label: 'Today', offset: 0, active: false },
      ],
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
