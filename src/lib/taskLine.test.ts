import { describe, expect, it } from 'vitest'
import { keepPlain, parseTaskLine } from './taskLine'

// A Monday.
const now = new Date(2026, 11, 21, 9, 40)
const parse = (text: string) => parseTaskLine(text, now, ['Health', 'Home'])

describe('parseTaskLine', () => {
  it('reads the title, date, time and category from one line', () => {
    expect(parse('Book dentist tomorrow 3pm #Health')).toEqual({
      title: 'Book dentist',
      due: '2026-12-22',
      dueTime: '15:00',
      category: 'Health',
      parts: [
        { kind: 'date', start: 13, end: 21 },
        { kind: 'time', start: 22, end: 25 },
        { kind: 'category', start: 26, end: 33 },
      ],
    })
  })
  it.each([
    ['Call mom today', '2026-12-21'],
    ['Call mom Tomorrow', '2026-12-22'],
    ['Call mom friday', '2026-12-25'],
    ['Call mom Sunday', '2026-12-27'],
    ['Call mom next Monday', '2026-12-28'],
    ['Call mom next friday', '2027-01-01'],
    ['Call mom next Sunday', '2027-01-03'],
    ['Call mom Dec 25', '2026-12-25'],
    ['Call mom December 25', '2026-12-25'],
    ['Call mom Sept 3', '2027-09-03'],
    ['Call mom 12/25', '2026-12-25'],
  ])('reads the date in “%s”', (text, due) => {
    expect(parse(text)).toMatchObject({ title: 'Call mom', due })
  })

  it('takes a weekday named on that weekday as a week away', () => {
    expect(parse('Call mom Monday').due).toBe('2026-12-28')
  })

  it('counts Sunday as the end of this week, so next Monday is the day after', () => {
    const sunday = new Date(2026, 11, 27, 12)
    expect(parseTaskLine('Call mom next Monday', sunday, []).due).toBe('2026-12-28')
    expect(parseTaskLine('Call mom next Sunday', sunday, []).due).toBe('2027-01-03')
  })

  it('moves a month and day that has passed to next year, but not today', () => {
    expect(parse('Call mom Dec 20').due).toBe('2027-12-20')
    expect(parse('Call mom 1/5').due).toBe('2027-01-05')
    expect(parse('Call mom Dec 21').due).toBe('2026-12-21')
  })

  it.each([
    ['Call mom 3pm', '15:00'],
    ['Call mom 3 PM', '15:00'],
    ['Call mom 3:30 pm', '15:30'],
    ['Call mom 15:30', '15:30'],
    ['Call mom 9:05', '09:05'],
    ['Call mom 12am', '00:00'],
    ['Call mom 12pm', '12:00'],
  ])('reads the time in “%s”, due today without a date', (text, dueTime) => {
    expect(parse(text)).toMatchObject({ title: 'Call mom', due: '2026-12-21', dueTime })
  })

  it('is due today without a date, and moves on at midnight', () => {
    expect(parse('Call mom')).toEqual({ title: 'Call mom', due: '2026-12-21', parts: [] })
    expect(parseTaskLine('Call mom', new Date(2026, 11, 22), []).due).toBe('2026-12-22')
  })

  it('uses an existing category’s spelling, and otherwise makes a new one', () => {
    expect(parse('Stretch #health').category).toBe('Health')
    expect(parse('Change oil #Car')).toMatchObject({ title: 'Change oil', category: 'Car' })
  })

  it('uses the last date, time and category, and leaves earlier ones in the title', () => {
    expect(parse('Move Friday 2pm call #Home to tomorrow 4pm #Health')).toMatchObject({
      title: 'Move Friday 2pm call #Home to',
      due: '2026-12-22',
      dueTime: '16:00',
      category: 'Health',
    })
  })

  it.each([
    ['Call April 2 pm', 'Call April', '14:00'],
    ['Meet June 10 am', 'Meet June', '10:00'],
    ['Meet June 10am', 'Meet June', '10:00'],
  ])('reads the number in “%s” as a time, not a day', (text, title, dueTime) => {
    expect(parse(text)).toMatchObject({ title, due: '2026-12-21', dueTime })
  })

  it('reads a day and a time after the same month', () => {
    expect(parse('Meet June 10 3pm')).toMatchObject({ title: 'Meet', due: '2027-06-10', dueTime: '15:00' })
  })

  it('takes “at” before a time and “on” before a date into the part', () => {
    expect(parse('Call mom on Friday at 3pm')).toEqual({
      title: 'Call mom',
      due: '2026-12-25',
      dueTime: '15:00',
      parts: [
        { kind: 'date', start: 9, end: 18 },
        { kind: 'time', start: 19, end: 25 },
      ],
    })
    expect(parse('On Dec 25, call mom').title).toBe('call mom')
    expect(parse('at 3pm').title).toBe('')
  })

  it('leaves “at” and “on” anywhere else', () => {
    expect(parse('Put lights on tree at home tomorrow 3pm').title).toBe('Put lights on tree at home')
    expect(parse('Carry on at Friday').title).toBe('Carry on at')
  })

  it('gives “at” and “on” back with the part turned into words', () => {
    const text = 'Call mom on Friday at 3pm'
    expect(parseTaskLine(text, now, [], [{ start: 19, end: 25 }]).title).toBe('Call mom at 3pm')
    expect(parseTaskLine(text, now, [], [{ start: 9, end: 18 }]).title).toBe('Call mom on Friday')
  })

  it.each([
    'Read Fridays by the sea',
    'Buy 3 lamps',
    'Meet at 3',
    'Fix today’s report',
    'Pay rent Feb 30',
    'Offer 24/7 support',
    'Set the timer to 25:00',
    'Meet at 13pm',
    'Renew passport Dec 25, 2028',
    'Renew passport 12/25/2028',
    'Mayor 5 visit',
    'Close ticket #12',
    'Learn C# basics',
    'See the sun rise',
    'Plan next week',
  ])('leaves “%s” as it is', (text) => {
    expect(parse(text)).toEqual({ title: text, due: '2026-12-21', parts: [] })
  })

  it.each(['', '  ', 'tomorrow', 'tomorrow 3pm #Health', 'Friday.'])('has no title in “%s”', (text) => {
    expect(parse(text).title).toBe('')
  })

  it('closes the gap a recognised part leaves', () => {
    expect(parse('Tomorrow, call mom').title).toBe('call mom')
    expect(parse('Call mom tomorrow, then dad').title).toBe('Call mom, then dad')
    expect(parse('Call mom, tomorrow').title).toBe('Call mom')
    expect(parse('Call tomorrow mom').title).toBe('Call mom')
  })

  it('keeps a part turned back into words in the title', () => {
    const text = 'Read Friday Night Lights'
    expect(parseTaskLine(text, now, [], [{ start: 5, end: 11 }])).toEqual({
      title: text,
      due: '2026-12-21',
      parts: [],
    })
  })

  it('goes back to an earlier date when the last one is turned back into words', () => {
    const text = 'Tomorrow read next Friday'
    expect(parseTaskLine(text, now, [], [{ start: 14, end: 25 }])).toMatchObject({
      title: 'read next Friday',
      due: '2026-12-22',
    })
  })
})

describe('keepPlain', () => {
  const friday = [{ start: 5, end: 11 }]

  it('keeps the words plain while typing around them', () => {
    expect(keepPlain(friday, 'Read Friday', 'Read Friday Night')).toEqual(friday)
    expect(keepPlain(friday, 'Read Friday', 'Reread Friday')).toEqual([{ start: 7, end: 13 }])
  })

  it('lets go once the words themselves are edited', () => {
    expect(keepPlain(friday, 'Read Friday', 'Read Frida')).toEqual([])
    expect(keepPlain(friday, 'Read Friday', 'Read Fridays')).toEqual([])
    expect(keepPlain(friday, 'Read Friday', '')).toEqual([])
    expect(keepPlain([{ start: 5, end: 10 }], 'Call Dec 2', 'Call Dec 25')).toEqual([])
  })
})
