import { describe, expect, it } from 'vitest'
import { costsDue, costWindow, currencyOf, monthForecast, nextMonthStart, toCostDays } from './costs'

describe('costWindow', () => {
  it('covers the last 7 days and the month so far, through today (UTC)', () => {
    expect(costWindow(new Date('2026-11-10T15:00:00Z'))).toEqual({
      today: '2026-11-10',
      start: '2026-11-01',
      end: '2026-11-11',
      forecastEnd: '2026-12-01',
    })
    // Early in the month the week reaches back into last month.
    expect(costWindow(new Date('2026-11-03T15:00:00Z')).start).toBe('2026-10-27')
  })

  it('uses the UTC day, not the local one', () => {
    // 9 PM in New York on Nov 30 is Dec 1 in UTC.
    expect(costWindow(new Date('2026-12-01T02:00:00Z')).today).toBe('2026-12-01')
  })

  it('rolls over the year', () => {
    expect(nextMonthStart('2026-12-15')).toBe('2027-01-01')
  })
})

describe('toCostDays', () => {
  const group = (name: string, amount: string) => ({ Keys: [name], Metrics: { UnblendedCost: { Amount: amount, Unit: 'USD' } } })

  it('totals each day by service, merging pages and dropping tiny amounts', () => {
    const days = toCostDays([
      { TimePeriod: { Start: '2026-11-09' }, Groups: [group('AWS Amplify', '0.5'), group('Tax', '0.00000001')] },
      { TimePeriod: { Start: '2026-11-08' }, Groups: [group('AWS Amplify', '0.25')] },
      { TimePeriod: { Start: '2026-11-09' }, Groups: [group('Amazon Route 53', '0.1')] },
      { TimePeriod: { Start: '2026-11-10' }, Groups: [] },
    ])
    expect(days).toEqual([
      { date: '2026-11-08', total: 0.25, services: { 'AWS Amplify': 0.25 } },
      { date: '2026-11-09', total: 0.6, services: { 'AWS Amplify': 0.5, 'Amazon Route 53': 0.1 } },
      { date: '2026-11-10', total: 0, services: {} },
    ])
  })

  it('keeps credits (negative amounts)', () => {
    expect(toCostDays([{ TimePeriod: { Start: '2026-11-09' }, Groups: [group('EC2', '1'), group('Credits', '-0.4')] }])[0].total).toBe(0.6)
  })

  it('reads the currency', () => {
    expect(currencyOf([{ Groups: [group('x', '1')] }])).toBe('USD')
    expect(currencyOf([])).toBe('USD')
  })
})

describe('costsDue', () => {
  const now = new Date('2026-11-10T12:00:00Z')
  it('fetches again after 15 minutes', () => {
    expect(costsDue(null, now)).toBe(true)
    expect(costsDue('2026-11-10T11:50:00Z', now)).toBe(false)
    expect(costsDue('2026-11-10T11:45:00Z', now)).toBe(true)
    expect(costsDue('garbage', now)).toBe(true)
  })
})

describe('monthForecast', () => {
  it('adds the forecast from today on to what was spent earlier this month', () => {
    const days = [
      { date: '2026-10-31', total: 5, services: {} },
      { date: '2026-11-01', total: 1, services: {} },
      { date: '2026-11-09', total: 2, services: {} },
      { date: '2026-11-10', total: 0.5, services: {} },
    ]
    expect(monthForecast(days, '2026-11-10', 10)).toBe(13)
  })
})
