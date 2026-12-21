import type { Task } from '../data/types'
import { fromISODate, toISODate } from './dates'
import { tasksOn } from './dayView'
import { isOverdue } from './tasks'

/**
 * Tasks Today would list on each day. Late ones are split out on today only, where every late task gathers; a past
 * day counts what is still open from it as due.
 */
export function weekTasks(tasks: Task[], keys: string[], now: Date): { due: number; late: number }[] {
  const today = toISODate(now)
  return keys.map((key) => {
    const shown = tasksOn(tasks, fromISODate(key), now)
    const late = key === today ? shown.filter((t) => isOverdue(t, now)).length : 0
    return { due: shown.length - late, late }
  })
}
