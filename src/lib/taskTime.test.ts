import { describe, expect, it } from 'vitest'
import {
  beforeLabel,
  cleanTime,
  pastDueTime,
  reminderFields,
  reminderLabel,
  reminderParts,
  reminderMoment,
  reminderOf,
  timeFields,
  timeLabel,
  wallMinutes,
} from './taskTime'

describe('times', () => {
  it('accepts only 24-hour HH:MM', () => {
    expect(cleanTime('09:05')).toBe('09:05')
    expect(cleanTime(' 23:59 ')).toBe('23:59')
    for (const bad of ['9:05', '24:00', '12:60', '5pm', '', null, 930]) expect(cleanTime(bad)).toBeUndefined()
  })

  it('words times and lead times', () => {
    expect(timeLabel('17:30')).toBe('5:30 PM')
    expect(timeLabel('09:00')).toBe('9 AM')
    expect(timeLabel('00:15')).toBe('12:15 AM')
    expect(timeLabel('12:00')).toBe('12 PM')
    expect([0, 15, 60, 120, 90, 1440, 2880].map(beforeLabel)).toEqual([
      'At the time',
      '15 min before',
      '1 hour before',
      '2 hours before',
      '1 h 30 min before',
      'The day before',
      '2 days before',
    ])
  })
})

describe('reminders', () => {
  it('reads and writes the stored fields', () => {
    expect(reminderOf({ remindBefore: 0 })).toEqual({ kind: 'before', minutes: 0 })
    expect(reminderOf({ remindAt: '08:00' })).toEqual({ kind: 'at', time: '08:00' })
    expect(reminderOf({})).toEqual({ kind: 'none' })
    expect(reminderFields({ kind: 'before', minutes: 30 }, true)).toEqual({ remindBefore: 30, remindAt: null })
    expect(reminderFields({ kind: 'at', time: '08:00' }, true)).toEqual({ remindBefore: null, remindAt: '08:00' })
    // No due time, no reminder.
    expect(reminderFields({ kind: 'before', minutes: 30 }, false)).toEqual({ remindBefore: null, remindAt: null })
    expect(reminderLabel({ remindAt: '16:30' })).toBe('At 4:30 PM')
    expect(reminderLabel({})).toBe('')
  })

  it('splits a reminder into what only a screen reader hears and what a row shows', () => {
    expect(reminderParts({ remindAt: '16:30' })).toEqual({ heard: 'At', shown: '4:30 PM' })
    expect(reminderParts({ remindBefore: 15 })).toEqual({ heard: '', shown: '15 min before' })
    expect(reminderParts({})).toBeNull()
  })

  it('works out when the reminder is due, crossing into the day before', () => {
    const due = { due: '2026-10-23', dueTime: '17:00' }
    expect(reminderMoment({ ...due, remindBefore: 15 })).toBe(wallMinutes('2026-10-23', 16 * 60 + 45))
    expect(reminderMoment({ ...due, remindBefore: 0 })).toBe(wallMinutes('2026-10-23', 17 * 60))
    expect(reminderMoment({ ...due, remindAt: '08:00' })).toBe(wallMinutes('2026-10-23', 8 * 60))
    expect(reminderMoment({ ...due, remindBefore: 1440 })).toBe(wallMinutes('2026-10-22', 17 * 60))
    expect(reminderMoment({ due: '2026-11-01', dueTime: '00:30', remindBefore: 60 })).toBe(
      wallMinutes('2026-10-31', 23 * 60 + 30),
    )
    expect(reminderMoment({ ...due })).toBeNull()
    expect(reminderMoment({ due: '2026-10-23', remindBefore: 15 })).toBeNull()
  })

  it('drops the time without a date, and the reminder without a time', () => {
    expect(timeFields('2026-10-23', '17:00', { remindBefore: 15 })).toEqual({
      dueTime: '17:00',
      remindBefore: 15,
      remindAt: null,
    })
    expect(timeFields(null, '17:00', { remindBefore: 15 })).toEqual({
      dueTime: null,
      remindBefore: null,
      remindAt: null,
    })
    expect(timeFields('2026-10-23', '', { remindAt: '08:00' })).toEqual({
      dueTime: null,
      remindBefore: null,
      remindAt: null,
    })
    expect(timeFields('2026-10-23', '5pm', {})).toEqual({ dueTime: null, remindBefore: null, remindAt: null })
  })

  it('knows when a time today has passed', () => {
    expect(pastDueTime('09:00', 9 * 60 + 1)).toBe(true)
    expect(pastDueTime('09:00', 9 * 60)).toBe(false)
    expect(pastDueTime(undefined, 23 * 60)).toBe(false)
  })
})
