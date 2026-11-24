// Booking a Vendor for a House Job (docs/adr/0001-house-booking-reuses-due-date-and-waiting.md). Pure, shared by the
// app and the agent tools: To book, Booked (the appointment is the open Occurrence's due date and time) or none.
import type { Task, Vendor } from '../data/types'
import { isISODate } from './dates'
import { cleanTime, timeLabel } from './taskTime'

export const BOOKING_STATES = ['to_book', 'booked'] as const
export type BookingState = typeof BOOKING_STATES[number]
export const BOOKERS = ['brandon', 'agent'] as const
export type Booker = typeof BOOKERS[number]

/**
 * A booking change. `booker` left out is the agent for an agent's change, and for an app change keeps the current one,
 * else Brandon; `vendorId` left out keeps the booked Vendor, else the usual one; null = no Vendor.
 */
export type BookingChange =
  | { state: 'to_book'; booker?: Booker; vendorId?: string | null }
  | { state: 'booked'; date: string; time: string; booker?: Booker; vendorId?: string | null }
  | { state: 'clear' }

/** Who is making the change: `by` = the agent's name, left out for Brandon in the app. */
export type BookingContext = { today: string; now: Date; by?: string; vendors: Vendor[] }

export type BookingFields = Pick<Task, 'bookingState' | 'booker' | 'bookingVendorId' | 'bookingBy' | 'bookingAt'>
/** Every booking field, cleared: what the next Occurrence starts with. */
export const NO_BOOKING: BookingFields = { bookingState: undefined, booker: undefined, bookingVendorId: undefined, bookingBy: undefined, bookingAt: undefined }
/**
 * What any change to a Booked Occurrence's date or time (Postpone, the job sheet's date, Next day) writes with it: the
 * booking and the due time go, since the date was the appointment. No time means no reminder either.
 */
export const UNBOOKED: Partial<Task> = { ...NO_BOOKING, dueTime: undefined, remindBefore: undefined, remindAt: undefined }

export const isBooked = (task: Pick<Task, 'done' | 'bookingState'>) => !task.done && task.bookingState === 'booked'
/**
 * Whether a row may be moved to Waiting on someone: any open task except a Booked Job (its appointment is arranged, and
 * Booked ends Waiting; ADR 0001). The desktop stopwatch is offered only when this is true.
 */
export const canMoveToWaiting = (task: Pick<Task, 'done' | 'bookingState'>) => !task.done && !isBooked(task)
export const isToBook = (task: Pick<Task, 'done' | 'bookingState'>) => !task.done && task.bookingState === 'to_book'

/** The fields a change writes to the open Occurrence `task`. Throws a plain message for a bad change. */
export function bookingPatch(task: Task, change: BookingChange, { today, now, by, vendors }: BookingContext): Partial<Task> {
  if (change.state === 'clear') return UNBOOKED
  const vendorId = change.vendorId === undefined ? task.bookingVendorId ?? task.usualVendorId : change.vendorId ?? undefined
  if (vendorId && !vendors.some(v => v.id === vendorId)) throw new Error('That vendor isn’t in your list. Pick another, or add them under Home.')
  const fields: Partial<Task> = {
    bookingState: change.state, booker: change.booker ?? (by ? 'agent' : task.booker ?? 'brandon'),
    bookingVendorId: vendorId, bookingBy: by || undefined, bookingAt: now.toISOString(),
  }
  if (change.state === 'to_book') return fields
  if (typeof change.date !== 'string' || !isISODate(change.date)) throw new Error('Enter the appointment date.')
  if (change.date < today) throw new Error('The appointment can’t be in the past.')
  const time = cleanTime(change.time)
  if (!time) throw new Error('Enter the appointment time.')
  return {
    ...fields, due: change.date, dueTime: time, remindBefore: undefined, remindAt: undefined,
    // Booked ends any waiting on a reply; moving to another day clears its place in the list.
    waitingSince: undefined, waitingOn: undefined, followUp: undefined,
    ...(change.date === task.due ? {} : { sortOrder: undefined }),
  }
}

/** "Tue, Nov 24 · 9 AM" (with the year when it isn't this year's). */
export function appointmentLabel(task: Pick<Task, 'due' | 'dueTime'>, today: string): string {
  if (!task.due) return ''
  const date = new Date(`${task.due}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', ...(task.due.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }) })
  return [date, task.dueTime && timeLabel(task.dueTime)].filter(Boolean).join(' · ')
}

/** What the job details say once a booking change is saved: "Booking cleared.", "Marked to book." or "Booked for Tue, Nov 24 · 9 AM.". */
export function bookingSavedMessage(change: BookingChange, today: string): string {
  if (change.state === 'clear') return 'Booking cleared.'
  if (change.state === 'to_book') return 'Marked to book.'
  return `Booked for ${appointmentLabel({ due: change.date, dueTime: change.time }, today)}.`
}

export const bookerLabel = (booker: Booker | undefined) => booker === 'agent' ? 'Agent' : 'You'

/** The booked Vendor, if it's still in the list. */
export const bookingVendorOf = (task: Pick<Task, 'bookingVendorId'>, vendors: Vendor[]) =>
  task.bookingVendorId ? vendors.find(v => v.id === task.bookingVendorId) : undefined

/**
 * A short line for House rows and job details: "To book · Lawn Doctor · Agent arranging" or
 * "Booked · Tue, Nov 24 · 9 AM · Lawn Doctor"; '' with no booking.
 */
export function bookingSummary(task: Task, vendors: Vendor[], today: string): string {
  if (task.done || !task.bookingState) return ''
  const vendor = bookingVendorOf(task, vendors)?.name
  if (task.bookingState === 'to_book') return ['To book', vendor, `${bookerLabel(task.booker)} ${task.booker === 'agent' ? 'is' : 'are'} arranging it`].filter(Boolean).join(' · ')
  return ['Booked', appointmentLabel(task, today), vendor].filter(Boolean).join(' · ')
}

/** The warning before a Booked Occurrence's date changes some other way (Postpone, the job sheet's date, Next day). */
export function rebookWarning(task: Task, vendors: Vendor[], today: string): string {
  const vendor = bookingVendorOf(task, vendors)?.name
  return `“${task.title}” is booked for ${appointmentLabel(task, today)}${vendor ? ` with ${vendor}` : ''}. Moving it clears the booking and its time; arrange a new appointment and mark it booked again.`
}

/** What moving an open task to `due` writes (Next day, the Later button): a Booked one loses its booking and time. */
export const movedFields = (task: Task, due: string): Partial<Task> => ({ due, sortOrder: undefined, ...(isBooked(task) ? UNBOOKED : {}) })
