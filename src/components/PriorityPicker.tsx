import type { Priority } from '../data/types'
import { PRIORITIES } from '../lib/tasks'

type Props = {
  value: Priority
  onChange: (value: Priority) => void
}

/** Low / Normal / High segmented control. */
export function PriorityPicker({ value, onChange }: Props) {
  return (
    <div className="segmented three" role="group" aria-label="Priority">
      {PRIORITIES.map((p) => (
        <button key={p.value} type="button" aria-pressed={value === p.value} onClick={() => onChange(p.value)}>
          {p.label}
        </button>
      ))}
    </div>
  )
}
