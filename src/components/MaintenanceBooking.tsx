import { useId, useState } from 'react'
import type { Task, Vendor } from '../data/types'
import {
  appointmentLabel,
  BOOKERS,
  bookerLabel,
  bookingPatch,
  bookingVendorOf,
  type Booker,
  type BookingChange,
} from '../lib/booking'
import { sortVendors } from '../lib/vendors'
import { useNow } from '../lib/now'

type Props = {
  /** The Job's open Occurrence as saved. */
  task: Task
  vendors: Vendor[]
  today: string
  disabled: boolean
  onBook: (change: BookingChange) => Promise<void>
}

type Mode = 'to_book' | 'booked' | null

/**
 * Booking controls in a Job's details: Book a pro (To book), Mark booked (the appointment becomes the due date and
 * time) and Clear booking. Any Job can be booked, DIY or Pro.
 */
export function MaintenanceBooking({ task, vendors, today, disabled, onBook }: Props) {
  const fieldId = useId()
  const now = useNow()
  const [mode, setMode] = useState<Mode>(null)
  const [booker, setBooker] = useState<Booker>(task.booker ?? 'brandon')
  const [vendorId, setVendorId] = useState(task.bookingVendorId ?? task.usualVendorId ?? '')
  const [date, setDate] = useState(task.bookingState === 'booked' ? (task.due ?? '') : '')
  const [time, setTime] = useState(task.bookingState === 'booked' ? (task.dueTime ?? '') : '')
  const state = task.bookingState
  const vendor = bookingVendorOf(task, vendors)
  const change: BookingChange | null =
    mode === 'to_book'
      ? { state: 'to_book', booker, vendorId: vendorId || null }
      : mode === 'booked'
        ? { state: 'booked', date, time, booker, vendorId: vendorId || null }
        : null
  let problem = ''
  // The same rules the store applies, so the form says what's wrong before saving (a blank form isn't an error yet).
  if (change && !(mode === 'booked' && (!date || !time)))
    try {
      bookingPatch(task, change, { today, now, vendors })
    } catch (error) {
      problem = (error as Error).message
    }
  const ready = !!change && !problem && (mode !== 'booked' || (!!date && !!time))

  const open = (next: Mode) => {
    setMode((m) => (m === next ? null : next))
    setBooker(task.booker ?? 'brandon')
    setVendorId(task.bookingVendorId ?? task.usualVendorId ?? '')
  }
  const submit = async () => {
    if (!change || !ready) return
    await onBook(change)
    setMode(null)
  }

  return (
    <section className="maintenance-booking" aria-label="Booking">
      <h3>Booking</h3>
      {state ? (
        <dl className="maintenance-facts">
          <div>
            <dt>Status</dt>
            <dd>
              <span className="tag maintenance-booking-tag" data-booking={state}>
                {state === 'booked' ? 'Booked' : 'To book'}
              </span>
            </dd>
          </div>
          {state === 'booked' && (
            <div>
              <dt>Appointment</dt>
              <dd>{appointmentLabel(task, today)}</dd>
            </div>
          )}
          <div>
            <dt>Vendor</dt>
            <dd>{vendor?.name ?? 'Not chosen'}</dd>
          </div>
          <div>
            <dt>Booker</dt>
            <dd>
              {bookerLabel(task.booker)}
              {task.bookingBy && ` · set by ${task.bookingBy}`}
            </dd>
          </div>
        </dl>
      ) : (
        <p className="maintenance-help">
          Getting someone in? Mark it To book, then Booked once there’s an appointment.
        </p>
      )}
      <div className="maintenance-booking-actions">
        {state !== 'to_book' && state !== 'booked' && (
          <button
            type="button"
            className="btn"
            disabled={disabled}
            aria-expanded={mode === 'to_book'}
            onClick={() => open('to_book')}
          >
            Book a pro
          </button>
        )}
        {state === 'to_book' && (
          <button
            type="button"
            className="btn"
            disabled={disabled}
            aria-expanded={mode === 'to_book'}
            onClick={() => open('to_book')}
          >
            Change
          </button>
        )}
        <button
          type="button"
          className="btn"
          disabled={disabled}
          aria-expanded={mode === 'booked'}
          onClick={() => open('booked')}
        >
          {state === 'booked' ? 'Change appointment' : 'Mark booked'}
        </button>
        {state && (
          <button
            type="button"
            className="btn ghost"
            disabled={disabled}
            onClick={() => void onBook({ state: 'clear' })}
          >
            Clear booking
          </button>
        )}
      </div>
      {mode && (
        <div className="maintenance-booking-form">
          {mode === 'booked' && (
            <div className="maintenance-booking-when">
              <label className="field-label" htmlFor={`${fieldId}-date`}>
                Appointment date
                <input
                  id={`${fieldId}-date`}
                  className="field"
                  type="date"
                  min={today}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </label>
              <label className="field-label" htmlFor={`${fieldId}-time`}>
                Time
                <input
                  id={`${fieldId}-time`}
                  className="field"
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                />
              </label>
            </div>
          )}
          <label className="field-label" htmlFor={`${fieldId}-vendor`}>
            Vendor
            <select
              id={`${fieldId}-vendor`}
              className="field"
              value={vendorId}
              onChange={(e) => setVendorId(e.target.value)}
            >
              <option value="">None</option>
              {sortVendors(vendors).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </label>
          <div className="field-label">
            Booker
            <div className="segmented maintenance-who" role="group" aria-label="Booker">
              {BOOKERS.map((b) => (
                <button key={b} type="button" aria-pressed={booker === b} onClick={() => setBooker(b)}>
                  {bookerLabel(b)}
                </button>
              ))}
            </div>
          </div>
          {problem && (
            <p className="maintenance-validation" role="alert">
              {problem}
            </p>
          )}
          {mode === 'booked' && (
            <p className="maintenance-help">The appointment becomes the due date and time. No reminder is set.</p>
          )}
          <button
            type="button"
            className="btn maintenance-save"
            disabled={disabled || !ready}
            onClick={() => void submit()}
          >
            {mode === 'booked' ? 'Save appointment' : 'Mark to book'}
          </button>
        </div>
      )}
    </section>
  )
}
