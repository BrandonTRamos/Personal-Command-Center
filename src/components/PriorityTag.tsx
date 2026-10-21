import type { Task } from '../data/types'
import { PRIORITIES, priorityOf } from '../lib/tasks'

/** Small label for high and low priority. Normal is the default, so it shows nothing. */
export function PriorityTag({ task }: { task: Task }) {
  const priority = priorityOf(task)
  if (priority === 'normal') return null
  return <span className={`tag priority ${priority}`}>{PRIORITIES.find((p) => p.value === priority)!.label}</span>
}
