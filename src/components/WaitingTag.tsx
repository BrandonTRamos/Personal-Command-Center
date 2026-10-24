import type { Task } from '../data/types'
import { toISODate } from '../lib/dates'
import { followUpLabel, followUpOn, isWaiting, waitingLabel } from '../lib/waiting'
import { HourglassIcon } from './Icons'

type Props = { task: Task; now: Date }

/** "⌛ Waiting on Mike · 3 days" on a waiting task. */
export function WaitingTag({ task, now }: Props) {
  if (!isWaiting(task)) return null
  return (
    <span className="repeat-tag waiting-tag">
      <HourglassIcon size={12} />
      <span>{waitingLabel(task, now)}</span>
    </span>
  )
}

/**
 * When to follow up on a waiting task: "Follow up Mon, Oct 26", highlighted once the day comes. `compact` (Today's
 * rows, which only show follow-ups that are due) just says "Follow up".
 */
export function FollowUpTag({ task, now, compact }: Props & { compact?: boolean }) {
  if (!isWaiting(task) || !task.followUp) return null
  const due = followUpOn(task, toISODate(now), true)
  return (
    <span className="repeat-tag follow-up-tag" data-due={due}>
      <HourglassIcon size={12} />
      {compact ? 'Follow up' : followUpLabel(task.followUp, now)}
    </span>
  )
}
