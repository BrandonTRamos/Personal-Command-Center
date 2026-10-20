import type { Task } from '../data/types'
import { dayDiff, fromISODate, monthDay, weekdayShort } from './dates'

export type TaskGroupName = 'Overdue' | 'Today' | 'Tomorrow' | 'This week' | 'Later'

export const GROUP_ORDER: TaskGroupName[] = ['Overdue', 'Today', 'Tomorrow', 'This week', 'Later']

export function groupOf(task: Task, now: Date): TaskGroupName {
  if (!task.due) return 'Later'
  const diff = dayDiff(now, fromISODate(task.due))
  if (diff < 0) return 'Overdue'
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  if (diff <= 6) return 'This week'
  return 'Later'
}

export function isOverdue(task: Task, now: Date): boolean {
  return !task.done && groupOf(task, now) === 'Overdue'
}

/** Due column in the desktop task list: "Today", "Wed, Oct 21", "Nov 3". */
export function dueLabel(task: Task, now: Date): string {
  if (!task.due) return 'No date'
  const due = fromISODate(task.due)
  const diff = dayDiff(now, due)
  if (diff === 0) return 'Today'
  return Math.abs(diff) <= 6 ? `${weekdayShort(due)}, ${monthDay(due)}` : monthDay(due)
}

/** Compact due label for the Today card: "Today", "Wed", or "Oct 18" once overdue. */
export function dueLabelShort(task: Task, now: Date): string {
  if (!task.due) return ''
  const due = fromISODate(task.due)
  const diff = dayDiff(now, due)
  if (diff === 0) return 'Today'
  return diff < 0 || diff > 6 ? monthDay(due) : weekdayShort(due)
}

/** Secondary line under a task title. */
export function taskMeta(task: Task, now: Date): string {
  if (task.done) {
    if (!task.doneAt) return 'Completed'
    const diff = dayDiff(now, fromISODate(task.doneAt))
    if (diff === 0) return 'Completed today'
    if (diff === -1) return 'Completed yesterday'
    return `Completed ${weekdayShort(fromISODate(task.doneAt))}`
  }
  if (task.note) return task.note
  if (!task.due) return 'No due date'
  const due = fromISODate(task.due)
  const label = `${weekdayShort(due)}, ${monthDay(due)}`
  return groupOf(task, now) === 'Overdue' ? `Due ${label}` : label
}
