import { describe, expect, it } from 'vitest'
import {
  checkRepeat,
  customDefaults,
  customToRule,
  firstOnOrAfter,
  nextOccurrence as next,
  parseRule,
  pinRule,
  PRESET_IDS,
  presetRule,
  resolveRepeat,
  RepeatError,
  ruleLabel as label,
  ruleToCustom,
  stateFor,
  upcoming,
} from './repeat'

const due = '2026-10-22' // a Thursday

describe('presets', () => {
  it('are worded for the due date', () => {
    expect(PRESET_IDS.map((id) => label(presetRule(id, due)))).toEqual([
      'Every day',
      'Every weekday',
      'Every week on Thu',
      'Every 2 weeks on Thu',
      'Every month on the 22nd',
      'Every month on the fourth Thu',
      'Every month on the last day',
      'Every year on Oct 22',
    ])
  })

  it('use "last" near the end of the month', () => {
    expect(label(presetRule('monthNth', '2026-10-29'))).toBe('Every month on the last Thu')
    expect(label(presetRule('monthDay', '2026-10-31'))).toBe('Every month on the last day')
    expect(label(presetRule('monthDay', '2026-10-30'))).toBe('Every month on the 30th')
    expect(label(presetRule('yearly', '2028-02-29'))).toBe('Every year in February on the 29th')
  })
})

describe('nextOccurrence on a fixed schedule', () => {
  it('advances past the due date and today when missed dates are skipped', () => {
    expect(next('FREQ=DAILY', 'due', '2026-10-22', '2026-10-22')).toEqual({ due: '2026-10-23', rule: 'FREQ=DAILY' })
    expect(next('FREQ=DAILY', 'due', '2026-10-19', '2026-10-22')?.due).toBe('2026-10-23') // 3 days late
    expect(next('FREQ=WEEKLY;BYDAY=TH', 'due', '2026-10-29', '2026-10-22')?.due).toBe('2026-11-05') // done early
  })

  it('keeps the phase of an every-2-weeks rule', () => {
    const rule = 'FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH'
    expect(next(rule, 'due', '2026-10-22', '2026-10-22')?.due).toBe('2026-11-02')
    expect(next(rule, 'due', '2026-10-22', '2026-11-10')?.due).toBe('2026-11-16')
  })

  it('lands days past the 28th on the last day of shorter months, then goes back', () => {
    const eom = presetRule('monthDay', '2027-01-31')
    expect(next(eom, 'due', '2027-01-31', '2027-01-31')?.due).toBe('2027-02-28')
    expect(next(eom, 'due', '2027-02-28', '2027-02-28')?.due).toBe('2027-03-31')
  })

  it('handles positions like "last weekday" and "second Sunday in May"', () => {
    expect(next('FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1', 'due', '2026-10-30', '2026-10-30')?.due).toBe(
      '2026-11-30',
    )
    expect(next('FREQ=YEARLY;BYMONTH=5;BYDAY=2SU', 'due', '2026-05-10', '2026-05-10')?.due).toBe('2027-05-09')
  })
})

describe('nextOccurrence counted from completion', () => {
  it('counts from today, clamping months', () => {
    expect(next('FREQ=MONTHLY;INTERVAL=3', 'done', '2026-06-01', '2026-08-31')?.due).toBe('2026-11-30')
    expect(next('FREQ=WEEKLY;INTERVAL=2', 'done', '2026-10-01', '2026-10-22')?.due).toBe('2026-11-05')
    expect(next('FREQ=DAILY;INTERVAL=10', 'done', null, '2026-10-22')?.due).toBe('2026-11-01')
    expect(next('FREQ=YEARLY', 'done', '2025-01-01', '2028-02-29')?.due).toBe('2029-02-28')
  })

  it('ignores a single day in the rule and counts from the completion day', () => {
    // Every 3 months on the 23rd, completed early on Dec 13
    expect(next('FREQ=MONTHLY;INTERVAL=3;BYMONTHDAY=23', 'done', '2026-12-23', '2026-12-13')?.due).toBe('2027-03-13')
    // Weekly on Mon, due Mon Nov 30, completed Sat Nov 28
    expect(next('FREQ=WEEKLY;BYDAY=MO', 'done', '2026-11-30', '2026-11-28')?.due).toBe('2026-12-05')
    // Monthly on the 23rd, completed Nov 20
    expect(next('FREQ=MONTHLY;BYMONTHDAY=23', 'done', '2026-11-23', '2026-11-20')?.due).toBe('2026-12-20')
  })

  // Due Thu Oct 22; completed early (Tue Oct 20), on time and late (Tue Oct 27).
  it.each([
    ['daily', ['2026-10-21', '2026-10-23', '2026-10-28']],
    ['weekly', ['2026-10-27', '2026-10-29', '2026-11-03']],
    ['biweekly', ['2026-11-03', '2026-11-05', '2026-11-10']],
    ['monthDay', ['2026-11-20', '2026-11-22', '2026-11-27']],
    ['yearly', ['2027-10-20', '2027-10-22', '2027-10-27']],
    // Patterns keep their meaning: the next matching date after the later of the due date and the completion day.
    ['weekdays', ['2026-10-23', '2026-10-23', '2026-10-28']],
    ['monthNth', ['2026-11-26', '2026-11-26', '2026-11-26']],
    ['monthLast', ['2026-10-31', '2026-10-31', '2026-10-31']],
  ] as const)('preset %s after completing', (id, expected) => {
    const rule = presetRule(id, due)
    expect(['2026-10-20', due, '2026-10-27'].map((done) => next(rule, 'done', due, done)?.due)).toEqual(expected)
  })

  it('counts a custom-editor rule from completion', () => {
    const rule = customToRule({
      ...customDefaults('2026-10-23'),
      freq: 'MONTHLY',
      interval: 3,
      monthMode: 'days',
      monthDays: '23',
    })
    expect(
      ['2026-10-20', '2026-10-23', '2026-10-30'].map((done) => next(rule, 'done', '2026-10-23', done)?.due),
    ).toEqual(['2027-01-20', '2027-01-23', '2027-01-30'])
  })

  it('clamps months and years to the month’s length, with the 29th–31st form ignored too', () => {
    expect(next(presetRule('monthDay', '2026-08-31'), 'done', '2026-08-31', '2026-08-31')?.due).toBe('2026-09-30')
    const quarterly31 = customToRule({
      ...customDefaults('2026-08-31'),
      freq: 'MONTHLY',
      interval: 3,
      monthMode: 'days',
      monthDays: '31',
    })
    expect(next(quarterly31, 'done', '2026-08-31', '2026-08-31')?.due).toBe('2026-11-30')
    expect(next(presetRule('yearly', '2028-02-29'), 'done', '2028-02-29', '2028-02-29')?.due).toBe('2029-02-28')
  })

  it('gives a pattern rule completed early its next date, never the one just completed or earlier', () => {
    // Mon and Thu, due Thu Oct 22, done Tue Oct 20: not Thu Oct 22 again
    expect(next('FREQ=WEEKLY;BYDAY=MO,TH', 'done', due, '2026-10-20')?.due).toBe('2026-10-26')
    // Last Friday, due Oct 30, done Oct 28
    expect(next('FREQ=MONTHLY;BYDAY=-1FR', 'done', '2026-10-30', '2026-10-28')?.due).toBe('2026-11-27')
    // Several days of the month, done late
    expect(next('FREQ=MONTHLY;BYMONTHDAY=1,15', 'done', '2026-10-15', '2026-10-20')?.due).toBe('2026-11-01')
  })

  it('keeps House interval Jobs (plain rules) counting from completion as before', () => {
    expect(next('FREQ=MONTHLY', 'done', '2026-11-30', '2026-11-08')?.due).toBe('2026-12-08')
    expect(next('FREQ=MONTHLY;INTERVAL=3', 'done', '2026-10-01', '2026-11-20')?.due).toBe('2027-02-20')
    expect(next('FREQ=YEARLY', 'done', '2027-01-15', '2026-11-20')?.due).toBe('2027-11-20')
    expect(next('FREQ=YEARLY;INTERVAL=3', 'done', null, '2024-10-01')?.due).toBe('2027-10-01')
  })

  it('never counts a rule in hours, minutes or seconds (hand-edited) as days', () => {
    for (const rule of ['FREQ=HOURLY;INTERVAL=2', 'FREQ=MINUTELY;INTERVAL=30', 'FREQ=SECONDLY'])
      expect(next(rule, 'done', null, '2026-11-23')?.due).toBe(next(rule, 'due', null, '2026-11-23')?.due)
  })

  it('still ends at an end date or when the count runs out', () => {
    expect(next('FREQ=WEEKLY;BYDAY=TH;UNTIL=20261028T000000Z', 'done', due, due)).toBeNull()
    expect(next('FREQ=WEEKLY;BYDAY=TH;COUNT=2', 'done', due, '2026-10-20')).toEqual({
      due: '2026-10-27',
      rule: 'FREQ=WEEKLY;BYDAY=TH;COUNT=1',
    })
    expect(next('FREQ=WEEKLY;BYDAY=TH;COUNT=1', 'done', due, due)).toBeNull()
    expect(next('FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;UNTIL=20261022T000000Z', 'done', due, due)).toBeNull()
  })
})

describe('endings', () => {
  it('counts down COUNT and stops at the end', () => {
    expect(next('FREQ=DAILY;COUNT=3', 'due', due, due)).toEqual({ due: '2026-10-23', rule: 'FREQ=DAILY;COUNT=2' })
    expect(next('FREQ=DAILY;COUNT=1', 'due', due, due)).toBeNull()
  })

  it('stops after UNTIL', () => {
    expect(next('FREQ=WEEKLY;BYDAY=TH;UNTIL=20261025T000000Z', 'due', due, due)).toBeNull()
    expect(next('FREQ=MONTHLY;INTERVAL=3;UNTIL=20261101T000000Z', 'done', null, due)).toBeNull()
  })
})

describe('parseRule', () => {
  it('reads English and RRULE', () => {
    expect(parseRule('every 2 weeks on monday and friday')).toBe('FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,FR')
    expect(parseRule('RRULE:FREQ=MONTHLY;BYDAY=-1FR')).toBe('FREQ=MONTHLY;BYDAY=-1FR')
  })

  it.each(['', 'blah blah', 'FREQ=HOURLY', 'FREQ=DAILY;BYHOUR=9', 'FREQ=NOPE'])('rejects %j', (bad) => {
    expect(() => parseRule(bad)).toThrow(RepeatError)
  })

  it.each([
    ['daily', 'FREQ=DAILY'],
    ['weekly', 'FREQ=WEEKLY'],
    ['Monthly', 'FREQ=MONTHLY'],
    ['yearly', 'FREQ=YEARLY'],
    ['annually', 'FREQ=YEARLY'],
    ['weekly on monday', 'FREQ=WEEKLY;BYDAY=MO'],
    ['every other day', 'FREQ=DAILY;INTERVAL=2'],
    ['every other week', 'FREQ=WEEKLY;INTERVAL=2'],
    ['every other month', 'FREQ=MONTHLY;INTERVAL=2'],
    ['every other year', 'FREQ=YEARLY;INTERVAL=2'],
    ['every other week on monday', 'FREQ=WEEKLY;INTERVAL=2;BYDAY=MO'],
    ['every fortnight', 'FREQ=WEEKLY;INTERVAL=2'],
    ['fortnightly', 'FREQ=WEEKLY;INTERVAL=2'],
  ])('accepts common wording %j', (text, rule) => {
    expect(parseRule(text)).toBe(rule)
  })

  it('still reads rules that already worked the same way', () => {
    expect(parseRule('every 2 weeks on Monday')).toBe('FREQ=WEEKLY;INTERVAL=2;BYDAY=MO')
    expect(parseRule('every week')).toBe('FREQ=WEEKLY')
    expect(parseRule('every month on the 15th')).toBe('FREQ=MONTHLY;BYMONTHDAY=15')
    expect(parseRule('FREQ=WEEKLY;INTERVAL=2;BYDAY=MO')).toBe('FREQ=WEEKLY;INTERVAL=2;BYDAY=MO')
  })

  // The parser throws its own errors for some phrases ("Unexpected end", "Unknown symbol"); they must read like ours.
  it.each(['every', 'every other', 'on monday', 'every 2nd tuesday', 'every quarter', 'every week until', 'hourly'])(
    'gives the readable message for %j',
    (bad) => {
      expect(() => parseRule(bad)).toThrow(RepeatError)
      expect(() => parseRule(bad)).toThrow(/Couldn't understand|daily, weekly, monthly or yearly/)
    },
  )
})

describe('pinRule', () => {
  it('fills in what a fixed schedule leaves to the start date', () => {
    expect(pinRule('FREQ=WEEKLY', due)).toBe('FREQ=WEEKLY;BYDAY=TH')
    expect(pinRule('FREQ=MONTHLY;INTERVAL=2', '2026-10-31')).toBe(
      'FREQ=MONTHLY;INTERVAL=2;BYMONTHDAY=28,29,30,31;BYSETPOS=-1',
    )
    expect(pinRule('FREQ=YEARLY', due)).toBe('FREQ=YEARLY;BYMONTH=10;BYMONTHDAY=22')
    expect(pinRule('FREQ=WEEKLY;BYDAY=MO', due)).toBe('FREQ=WEEKLY;BYDAY=MO')
  })
})

describe('ruleLabel', () => {
  it.each([
    ['FREQ=MONTHLY;BYMONTHDAY=1,15', 'due', 'Every month on the 1st and 15th'],
    ['FREQ=MONTHLY;BYMONTHDAY=15,-1', 'due', 'Every month on the 15th and last day'],
    ['FREQ=MONTHLY;BYDAY=SA,SU;BYSETPOS=1', 'due', 'Every month on the first weekend day'],
    ['FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1', 'due', 'Every month on the last weekday'],
    ['FREQ=YEARLY;BYMONTH=5;BYDAY=2SU', 'due', 'Every year in May on the second Sun'],
    ['FREQ=WEEKLY;BYDAY=TH,MO;UNTIL=20271231T000000Z', 'due', 'Every week on Mon and Thu until Dec 31, 2027'],
    ['FREQ=DAILY;COUNT=5', 'due', 'Every day · 5 left'],
    ['FREQ=MONTHLY;INTERVAL=3', 'done', 'Every 3 months after done'],
    ['FREQ=WEEKLY;BYDAY=TH', 'done', 'Every week after done'],
    ['FREQ=WEEKLY;INTERVAL=2;BYDAY=TH', 'done', 'Every 2 weeks after done'],
    ['FREQ=MONTHLY;INTERVAL=3;BYMONTHDAY=23', 'done', 'Every 3 months after done'],
    ['FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1', 'done', 'Every month after done'],
    ['FREQ=YEARLY;BYMONTH=10;BYMONTHDAY=22', 'done', 'Every year after done'],
    ['FREQ=WEEKLY;BYDAY=TH;COUNT=3', 'done', 'Every week · 3 left after done'],
    ['FREQ=WEEKLY;BYDAY=TH', 'due', 'Every week on Thu'],
    ['FREQ=WEEKLY;BYDAY=MO,TH', 'done', 'Every week on Mon and Thu after done'],
    ['FREQ=MONTHLY;BYDAY=-1FR', 'done', 'Every month on the last Fri after done'],
    ['FREQ=MONTHLY;BYMONTHDAY=-1', 'done', 'Every month on the last day after done'],
    ['FREQ=WEEKLY;BYDAY=SA,SU', 'due', 'Every weekend day'],
    ['garbage', 'due', 'Repeats'],
  ] as const)('%s → %s', (rule, from, text) => {
    expect(label(rule, from)).toBe(text)
  })
})

describe('custom editor', () => {
  const c = customDefaults(due)

  it('builds rules from the controls', () => {
    expect(customToRule({ ...c, freq: 'WEEKLY', interval: 2, weekdays: [3, 0] })).toBe(
      'FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH',
    )
    expect(customToRule({ ...c, freq: 'MONTHLY', monthMode: 'days', monthDays: '1st, 15, last' })).toBe(
      'FREQ=MONTHLY;BYMONTHDAY=1,15,-1',
    )
    expect(customToRule({ ...c, freq: 'MONTHLY', monthMode: 'nth', nth: -1, nthKind: 'weekday' })).toBe(
      'FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1',
    )
    expect(customToRule({ ...c, freq: 'YEARLY', months: [5], monthMode: 'nth', nth: 2, nthKind: 'SU' })).toBe(
      'FREQ=YEARLY;BYMONTH=5;BYDAY=+2SU',
    )
    expect(customToRule({ ...c, freq: 'DAILY', interval: 3, end: 'count', count: 4 })).toBe(
      'FREQ=DAILY;INTERVAL=3;COUNT=4',
    )
  })

  it('explains what is missing', () => {
    expect(() => customToRule({ ...c, freq: 'WEEKLY', weekdays: [] })).toThrow(/at least one day/)
    expect(() => customToRule({ ...c, freq: 'MONTHLY', monthDays: '1, 40' })).toThrow(/isn't a day/)
  })

  it.each([
    'FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH',
    'FREQ=MONTHLY;BYMONTHDAY=1,15,-1',
    'FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1',
    'FREQ=YEARLY;BYMONTH=5;BYDAY=+2SU',
    'FREQ=DAILY;INTERVAL=3;COUNT=4',
    'FREQ=MONTHLY;BYMONTHDAY=28,29,30;BYSETPOS=-1',
    'FREQ=WEEKLY;BYDAY=FR;UNTIL=20271231T000000Z',
  ])('shows %s in the controls and back', (rule) => {
    const back = ruleToCustom(rule, due)
    expect(back).not.toBeNull()
    expect(label(customToRule(back!))).toBe(label(rule))
  })

  it('falls back to text for shapes the controls cannot show', () => {
    expect(ruleToCustom('FREQ=YEARLY;BYWEEKNO=20', due)).toBeNull()
  })
})

describe('editor state', () => {
  it('opens stored rules as a preset, the custom controls, or text', () => {
    expect(stateFor('FREQ=WEEKLY;BYDAY=TH', 'due', due).choice).toBe('weekly')
    expect(stateFor(null, null, due).choice).toBe('never')
    const st = stateFor('FREQ=MONTHLY;BYMONTHDAY=1,15', 'due', due)
    expect([st.choice, st.custom.monthDays, st.typed]).toEqual(['custom', '1, 15', ''])
    expect(stateFor('FREQ=YEARLY;BYWEEKNO=20', 'due', due).typed).toBe('FREQ=YEARLY;BYWEEKNO=20')
  })

  it('resolves what to save, and rejects rules that never happen', () => {
    const st = stateFor(null, null, due)
    expect(resolveRepeat({ ...st, choice: 'custom', typed: 'every month' }, '2026-10-31')).toEqual({
      rule: 'FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1',
      from: 'due',
    })
    expect(resolveRepeat({ ...st, choice: 'custom', typed: 'every 3 months', from: 'done' }, due)).toEqual({
      rule: 'FREQ=MONTHLY;INTERVAL=3',
      from: 'done',
    })
    expect(resolveRepeat(st, due)).toBeNull()
    expect(checkRepeat({ ...st, choice: 'custom', typed: 'FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=30' }, due)).toEqual({
      ok: false,
      error: 'This rule never happens (or has already ended).',
    })
    expect(checkRepeat({ ...st, choice: 'custom', typed: 'every quarter' }, due)).toEqual({
      ok: false,
      error: "Couldn't understand “every quarter”. Try “every 2 weeks on Monday” or FREQ=MONTHLY;BYDAY=-1FR.",
    })
  })

  it('previews dates', () => {
    expect(firstOnOrAfter('FREQ=WEEKLY;BYDAY=MO', due)).toBe('2026-10-26')
    expect(upcoming('FREQ=MONTHLY;BYDAY=-1FR', due, 3)).toEqual(['2026-10-30', '2026-11-27', '2026-12-25'])
  })
})
