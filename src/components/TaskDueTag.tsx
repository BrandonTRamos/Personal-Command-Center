import type { Task } from '../data/types'
import { timeLabel } from '../lib/taskTime'
import { followUpLabel, isWaiting } from '../lib/waiting'
import { isOverdue, lateDue, lateLabel, rowDue } from '../lib/tasks'

type Props = { task: Task; now: Date; onOpen: () => void }

/** Today shows how late a task is, otherwise just the time. Waiting tasks use their follow-up tag. */
export function TodayTaskTime({ task, now, onOpen }: Props) {
  if (isOverdue(task, now)) return <TaskDueTag task={task} now={now} onOpen={onOpen} />
  return task.dueTime && !isWaiting(task) ? <span className="row-due">{timeLabel(task.dueTime)}</span> : null
}

/** "2 days late", read out with the full due date and time. */
export function LateText({ task, now }: { task: Task; now: Date }) {
  return (
    <>
      {lateLabel(task, now)}
      <span className="sr-only">, {lateDue(task, now)}</span>
    </>
  )
}

/** How late a task is, in red words at the right of its row, or when it's due. */
export function TaskDueTag({ task, now, onOpen }: Props) {
  const late = isOverdue(task, now)
  const due = late ? null : rowDue(task, now)
  if (!late && !due) return null
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- Extra tap area for the row. RowOpen beside it opens the same task from the keyboard.
    <span className="row-due" data-overdue={late} onClick={onOpen}>
      {late && <LateText task={task} now={now} />}
      {due?.heard && <span className="sr-only">{due.shown ? `${due.heard} · ` : due.heard}</span>}
      {due?.shown}
    </span>
  )
}

/** When to follow up on a waiting task, where other rows have their date. Read out as "Follow up Mon, Oct 26". */
export function FollowUpDate({ task, now, onOpen }: Props) {
  if (!isWaiting(task) || !task.followUp) return null
  const when = followUpLabel(task.followUp, now).replace('Follow up ', '')
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- Extra tap area for the row. RowOpen beside it opens the same task from the keyboard.
    <span className="row-due" onClick={onOpen}>
      <span className="sr-only">Follow up </span>
      {when[0].toUpperCase() + when.slice(1)}
    </span>
  )
}
