import { useId, useState } from 'react'
import type { Task } from '../data/types'
import { maintenanceDate, postponedDue, type PostponeBy } from '../lib/maintenance'

type Props = {
  /** The open, dated occurrence as saved (not the form's unsaved Next due). */
  task: Task
  disabled: boolean
  /** Resolves true once postponed; false (failed, or the booking question cancelled) keeps the picker open. */
  onPostpone: (by: PostponeBy, due: string) => Promise<boolean>
}

/** Postpone: 1 week, 2 weeks or a picked later date. Moves the due date without recording the job as done. */
export function MaintenancePostpone({ task, disabled, onPostpone }: Props) {
  const fieldId = useId()
  const [picking, setPicking] = useState(false)
  const [date, setDate] = useState('')
  const earliest = postponedDue(task, { days: 1 })
  let pickError = ''
  if (date)
    try {
      postponedDue(task, { date })
    } catch (error) {
      pickError = (error as Error).message
    }

  const go = async (by: PostponeBy) => {
    if (!(await onPostpone(by, postponedDue(task, by)))) return
    setPicking(false)
    setDate('')
  }

  return (
    <div className="maintenance-postpone" role="group" aria-labelledby={`${fieldId}-label`}>
      <span id={`${fieldId}-label`} className="field-label">
        Postpone
      </span>
      <div className="maintenance-postpone-options">
        <button type="button" className="btn" disabled={disabled} onClick={() => void go({ days: 7 })}>
          1 week
        </button>
        <button type="button" className="btn" disabled={disabled} onClick={() => void go({ days: 14 })}>
          2 weeks
        </button>
        <button
          type="button"
          className="btn"
          disabled={disabled}
          aria-expanded={picking}
          onClick={() => setPicking((p) => !p)}
        >
          Pick a date
        </button>
      </div>
      {picking && (
        <div className="maintenance-postpone-pick">
          <label className="field-label" htmlFor={`${fieldId}-date`}>
            New due date
            <input
              id={`${fieldId}-date`}
              className="field"
              type="date"
              min={earliest}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="btn"
            disabled={disabled || !date || !!pickError}
            onClick={() => void go({ date })}
          >
            Postpone
          </button>
        </div>
      )}
      {pickError && (
        <p className="maintenance-validation" role="alert">
          {pickError}
        </p>
      )}
      <p className="maintenance-help">
        Moves it from {maintenanceDate(task.due)} without marking it done. The schedule after it stays the same.
      </p>
    </div>
  )
}
