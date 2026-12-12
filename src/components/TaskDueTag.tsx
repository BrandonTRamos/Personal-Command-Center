import type { Task } from '../data/types'
import { timeLabel } from '../lib/taskTime'
import { isWaiting } from '../lib/waiting'
import { isOverdue, taskMeta } from '../lib/tasks'

type Props = { task: Task; now: Date; onOpen: () => void }

/** Today shows overdue dates, otherwise just the time. Waiting tasks use their follow-up tag. */
export function TodayTaskTime({ task, now, onOpen }: Props) {
  if (isOverdue(task, now)) return <TaskDueTag task={task} now={now} onOpen={onOpen} />
  return task.dueTime && !isWaiting(task) ? <span className="row-time">{timeLabel(task.dueTime)}</span> : null
}

/** Shared due-date pill. Agent notes never replace the date inside it. */
export function TaskDueTag({ task, now, onOpen }: Props) {
  return (
    <span className="tag task-row-due" data-overdue={isOverdue(task, now)} onClick={onOpen}>
      {taskMeta({ ...task, note: undefined }, now)}
    </span>
  )
}
