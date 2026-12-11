import { useState, type SubmitEvent } from 'react'
import type { Task, Waiting } from '../data/types'
import { useSheet } from '../lib/useSheet'
import { canMoveToWaiting } from '../lib/booking'
import { isWaiting, WAITING_ON_MAX, waitingFor } from '../lib/waiting'
import { StopwatchIcon } from './Icons'

type FieldsProps = {
  /** Prefix for input ids, unique on the page. */
  id: string
  task: Task
  now: Date
  on: string
  onOn: (on: string) => void
  followUp: string
  onFollowUp: (followUp: string) => void
  autoFocus?: boolean
}

/** "Waiting on" (who) and "Follow up" (a day), shared by the task sheet and the stopwatch button's form. */
export function WaitingFields({ id, task, now, on, onOn, followUp, onFollowUp, autoFocus }: FieldsProps) {
  return (
    <>
      <label className="field-label">
        Waiting on
        <input
          className="field"
          type="text"
          placeholder="Who or what, e.g. Mike (optional)"
          maxLength={WAITING_ON_MAX}
          value={on}
          autoFocus={autoFocus}
          onChange={(e) => onOn(e.target.value)}
        />
        {task.waitingSince && <span className="field-hint">Waiting {waitingFor(task.waitingSince, now)}.</span>}
      </label>
      <div className="field-label">
        <label htmlFor={`${id}-follow-up`}>Follow up</label>
        <div className="qa-due">
          <input
            id={`${id}-follow-up`}
            className="field"
            type="date"
            value={followUp}
            onChange={(e) => onFollowUp(e.target.value)}
            onClick={(e) => e.currentTarget.showPicker?.()}
          />
          <button type="button" className="btn qa-nodate" aria-pressed={followUp === ''} onClick={() => onFollowUp('')}>
            None
          </button>
        </div>
        <span className="field-hint">
          {followUp
            ? 'If it’s still waiting then, it comes back to Today and you get a notification at your morning brief time.'
            : 'While waiting it stays off Today and its reminder is paused.'}
        </span>
      </div>
    </>
  )
}

/** Stopwatch on a task row, beside Edit: opens the Waiting form. Highlighted while the task is waiting. None on a Booked Job. */
export function WaitingButton({ task, onOpen }: { task: Task; onOpen: () => void }) {
  if (!canMoveToWaiting(task)) return null
  const waiting = isWaiting(task)
  const label = waiting ? `Waiting details: ${task.title}` : `Move to Waiting: ${task.title}`
  return (
    <button
      type="button"
      className="icon-ghost notes-btn waiting-btn"
      data-on={waiting}
      aria-label={label}
      title={waiting ? 'Waiting details' : 'Waiting on someone'}
      onClick={(e) => {
        // Rows open the task sheet on tap; this opens only the waiting form.
        e.stopPropagation()
        onOpen()
      }}
    >
      <StopwatchIcon size={18} />
    </button>
  )
}

type SheetProps = {
  task: Task
  now: Date
  /** Saves the waiting state; null puts the task back to open. */
  onSave: (id: string, waiting: Waiting | null) => void
  onClose: () => void
}

/** The waiting fields on their own: saving moves the task to Waiting (or updates it); Back to open undoes that. */
export function WaitingSheet({ task, now, onSave, onClose }: SheetProps) {
  const sheetRef = useSheet(onClose)
  const waiting = isWaiting(task)
  const [on, setOn] = useState(task.waitingOn ?? '')
  const [followUp, setFollowUp] = useState(task.followUp ?? '')

  const submit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    onSave(task.id, { on, followUp: followUp || null })
    onClose()
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <form
        ref={sheetRef}
        className="sheet task-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={`Waiting: ${task.title}`}
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
      >
        <div className="stack-4">
          <h2>{waiting ? 'Waiting' : 'Move to Waiting'}</h2>
          <div className="muted-13">{task.title}</div>
        </div>
        <WaitingFields
          id="waiting"
          task={task}
          now={now}
          on={on}
          onOn={setOn}
          followUp={followUp}
          onFollowUp={setFollowUp}
          autoFocus={!waiting}
        />
        <div className="sheet-actions">
          {waiting ? (
            <button
              type="button"
              className="btn"
              onClick={() => {
                onSave(task.id, null)
                onClose()
              }}
            >
              Back to open
            </button>
          ) : (
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
          )}
          <button type="submit" className="btn primary">
            {waiting ? 'Save' : 'Move to Waiting'}
          </button>
        </div>
      </form>
    </div>
  )
}
