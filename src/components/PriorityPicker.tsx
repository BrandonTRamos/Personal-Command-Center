import type { Priority } from '../data/types'
import { PRIORITIES } from '../lib/tasks'
import { ViewSwitch } from './ViewSwitch'

type Props = {
  value: Priority
  onChange: (value: Priority) => void
}

/** Low / Normal / High switch. */
export function PriorityPicker({ value, onChange }: Props) {
  return <ViewSwitch label="Priority" options={PRIORITIES} value={value} onChange={onChange} />
}
