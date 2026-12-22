import { fromISODate, headerDate } from './dates'
import type { TaskLine } from './taskLine'
import { timeLabel } from './taskTime'

/** What adding the typed line will save besides its title, shown beside it as you type. */
export function taskLineLabel({ title, due, dueTime, category }: TaskLine, now: Date): string {
  if (!title) return 'Type what needs doing'
  const day = fromISODate(due)
  const date = headerDate(day) + (day.getFullYear() === now.getFullYear() ? '' : `, ${day.getFullYear()}`)
  return [date, dueTime && timeLabel(dueTime), category].filter(Boolean).join(' · ')
}
