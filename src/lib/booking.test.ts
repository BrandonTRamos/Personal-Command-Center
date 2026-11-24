import { describe, expect, it } from 'vitest'
import type { Task, Vendor } from '../data/types'
import { appointmentLabel, bookingPatch, bookingSavedMessage, bookingSummary, canMoveToWaiting, isBooked, movedFields, rebookWarning } from './booking'

const vendors: Vendor[] = [{ id: 'v2', name: 'Lawn Doctor' }]
const job = (fields: Partial<Task>): Task => ({ id: 'j', title: 'Aerate lawn', due: '2026-11-24', done: false, maintenanceId: 'j', ...fields })

describe('booking wording', () => {
  it('says when the appointment is, with the year only when it is not this year', () => {
    expect(appointmentLabel({ due: '2026-11-24', dueTime: '09:00' }, '2026-11-20')).toBe('Tue, Nov 24 · 9 AM')
    expect(appointmentLabel({ due: '2027-01-05', dueTime: '14:30' }, '2026-11-20')).toBe('Tue, Jan 5, 2027 · 2:30 PM')
  })
  it('sums up To book and Booked for House rows, and nothing without a booking or once done', () => {
    expect(bookingSummary(job({ bookingState: 'to_book', booker: 'agent', bookingVendorId: 'v2' }), vendors, '2026-11-20')).toBe('To book · Lawn Doctor · Agent is arranging it')
    expect(bookingSummary(job({ bookingState: 'to_book', booker: 'brandon' }), vendors, '2026-11-20')).toBe('To book · You are arranging it')
    expect(bookingSummary(job({ bookingState: 'booked', dueTime: '09:00', bookingVendorId: 'v2' }), vendors, '2026-11-20')).toBe('Booked · Tue, Nov 24 · 9 AM · Lawn Doctor')
    expect(bookingSummary(job({}), vendors, '2026-11-20')).toBe('')
    expect(bookingSummary(job({ bookingState: 'booked', done: true }), vendors, '2026-11-20')).toBe('')
    expect(isBooked(job({ bookingState: 'booked', done: true }))).toBe(false)
  })
  it('moving a Booked job a day clears its booking and time; anything else just moves', () => {
    expect(movedFields(job({ bookingState: 'booked', dueTime: '09:00', bookingVendorId: 'v2' }), '2026-11-25')).toMatchObject({ due: '2026-11-25', dueTime: undefined, bookingState: undefined, bookingVendorId: undefined })
    expect(movedFields(job({ bookingState: 'to_book', dueTime: '09:00' }), '2026-11-25')).toEqual({ due: '2026-11-25', sortOrder: undefined })
    expect(rebookWarning(job({ bookingState: 'booked', dueTime: '09:00', bookingVendorId: 'v2' }), vendors, '2026-11-20')).toMatch(/^“Aerate lawn” is booked for Tue, Nov 24 · 9 AM with Lawn Doctor\. Moving it clears the booking/)
  })
})


describe('the Booker left out', () => {
  const ctx = { today: '2026-11-20', now: new Date('2026-11-20T15:00:00Z'), vendors }
  it('is the agent for an agent’s change, even when Brandon was arranging it', () => {
    expect(bookingPatch(job({ bookingState: 'to_book', booker: 'brandon' }), { state: 'to_book' }, { ...ctx, by: 'House agent' }).booker).toBe('agent')
    expect(bookingPatch(job({}), { state: 'booked', date: '2026-11-24', time: '09:00' }, { ...ctx, by: 'House agent' }).booker).toBe('agent')
  })
  it('keeps the current one for an app change, else Brandon', () => {
    expect(bookingPatch(job({ bookingState: 'to_book', booker: 'agent' }), { state: 'to_book' }, ctx).booker).toBe('agent')
    expect(bookingPatch(job({}), { state: 'to_book' }, ctx).booker).toBe('brandon')
  })
  it('a Booker given always wins', () => {
    expect(bookingPatch(job({}), { state: 'to_book', booker: 'brandon' }, { ...ctx, by: 'House agent' }).booker).toBe('brandon')
  })
})

describe('what the job details say once a booking is saved', () => {
  it('names the change, with the appointment once Booked', () => {
    expect(bookingSavedMessage({ state: 'clear' }, '2026-11-20')).toBe('Booking cleared.')
    expect(bookingSavedMessage({ state: 'to_book' }, '2026-11-20')).toBe('Marked to book.')
    expect(bookingSavedMessage({ state: 'booked', date: '2026-11-24', time: '09:00' }, '2026-11-20')).toBe('Booked for Tue, Nov 24 · 9 AM.')
  })
})

describe('may this row be moved to Waiting', () => {
  it('not a Booked Job (Booked ends Waiting), but an ordinary task and a Job that is not Booked may', () => {
    expect(canMoveToWaiting(job({ bookingState: 'booked', dueTime: '09:00' }))).toBe(false)
    expect(canMoveToWaiting(job({ maintenanceId: undefined, title: 'Call Mike' }))).toBe(true)
    expect(canMoveToWaiting(job({}))).toBe(true)
    expect(canMoveToWaiting(job({ bookingState: 'to_book' }))).toBe(true)
  })
  it('not a completed task or Job', () => {
    expect(canMoveToWaiting(job({ done: true }))).toBe(false)
    expect(canMoveToWaiting(job({ maintenanceId: undefined, title: 'Call Mike', done: true }))).toBe(false)
  })
})
