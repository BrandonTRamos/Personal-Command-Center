import type { Task } from '../data/types'
import { ruleLabel } from '../lib/repeat'
import { RepeatIcon } from './Icons'

/** Marks a repeating task: "↻ Every Mon" in lists, or just the icon where space is tight. */
export function RepeatTag({ task, compact }: { task: Task; compact?: boolean }) {
  if (!task.repeat) return null
  const label = ruleLabel(task.repeat, task.repeatFrom)
  if (compact) {
    return (
      <span className="repeat-mark" role="img" aria-label={`Repeats: ${label}`} title={label}>
        <RepeatIcon size={14} />
      </span>
    )
  }
  return (
    <span className="repeat-tag">
      <RepeatIcon size={12} />
      {label}
    </span>
  )
}
