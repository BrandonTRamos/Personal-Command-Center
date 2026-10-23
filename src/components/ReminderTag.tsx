import type { Task } from '../data/types'
import { reminderLabel } from '../lib/taskTime'
import { BellIcon } from './Icons'

/** Marks a task with a push reminder: "🔔 15 min before" in lists, or just the bell where space is tight. */
export function ReminderTag({ task, compact }: { task: Task; compact?: boolean }) {
  const label = task.dueTime ? reminderLabel(task) : ''
  if (!label) return null
  if (compact) {
    return (
      <span className="repeat-mark" role="img" aria-label={`Reminder: ${label}`} title={`Reminder: ${label}`}>
        <BellIcon size={14} />
      </span>
    )
  }
  return (
    <span className="repeat-tag">
      <BellIcon size={12} />
      {label}
    </span>
  )
}
