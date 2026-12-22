import { WAITING_OPTIONS } from './waitingOptions'
import { ViewSwitch } from './ViewSwitch'
import { useState } from 'react'
import type { Task, Waiting } from '../data/types'
import { isBooked } from '../lib/booking'
import { useNow } from '../lib/now'
import { followUpLabel, isWaiting, waitingLabel } from '../lib/waiting'
import { WaitingFields } from './WaitingSheet'

type Props = {
  /** The Job's open Occurrence as saved. */
  task: Task
  disabled: boolean
  /** Saves the waiting state; null puts the Job back to open. */
  onWait: (waiting: Waiting | null) => Promise<void>
}

/**
 * Waiting on someone (a Vendor's reply, a quote) in a Job's details: the task sheet's Status switch and shared waiting
 * fields. A waiting Job leaves Today and Tasks until its follow-up day and stays in House.
 */
export function MaintenanceWaiting({ task, disabled, onWait }: Props) {
  const now = useNow()
  const waiting = isWaiting(task)
  const [editing, setEditing] = useState(false)
  const [on, setOn] = useState(task.waitingOn ?? '')
  const [followUp, setFollowUp] = useState(task.followUp ?? '')
  const booked = isBooked(task)

  const save = async () => {
    await onWait({ on, followUp: followUp || null })
    setEditing(false)
  }

  return (
    <section className="maintenance-waiting" aria-label="Waiting on">
      <h3>Waiting on</h3>
      {waiting && (
        <p className="maintenance-waiting-line">
          <strong>{waitingLabel(task, now)}</strong>
          {task.followUp && <span>{followUpLabel(task.followUp, now)}</span>}
        </p>
      )}
      {booked ? (
        <p className="maintenance-help">
          Booked, so it isn’t waiting on anyone. Clear the booking first to wait on a reply.
        </p>
      ) : (
        <>
          {!waiting && !editing && (
            <p className="maintenance-help">
              Waiting on a reply or a quote? It leaves Today and Tasks until the follow-up day, and stays here.
            </p>
          )}
          <div className="field-label">
            Status
            <ViewSwitch
              label="Waiting status"
              disabled={disabled}
              options={WAITING_OPTIONS}
              value={waiting || editing ? 'waiting' : 'open'}
              onChange={(next) => {
                if (next === 'open' && waiting) void onWait(null)
                setEditing(next === 'waiting')
              }}
            />
          </div>
          {editing && (
            <div className="maintenance-waiting-form">
              <WaitingFields
                id={`maintenance-waiting-${task.id}`}
                task={task}
                now={now}
                on={on}
                onOn={setOn}
                followUp={followUp}
                onFollowUp={setFollowUp}
                autoFocus={!waiting}
              />
              <button type="button" className="btn maintenance-save" disabled={disabled} onClick={() => void save()}>
                {waiting ? 'Save' : 'Move to Waiting'}
              </button>
            </div>
          )}
          {waiting && !editing && (
            <button type="button" className="btn" disabled={disabled} onClick={() => setEditing(true)}>
              Change
            </button>
          )}
        </>
      )}
    </section>
  )
}
