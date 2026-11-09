import type { Task } from '../data/types'
import { isOverdue, taskMeta } from '../lib/tasks'

/** Shared due-date pill. Agent notes never replace the date inside it. */
export function TaskDueTag({ task, now, onOpen }: { task: Task; now: Date; onOpen: () => void }) {
  return (
    <span className="tag task-row-due" data-overdue={isOverdue(task, now)} onClick={onOpen}>
      {taskMeta({ ...task, note: undefined }, now)}
    </span>
  )
}
