import { describe, expect, it } from 'vitest'
import { costsDue, costWindow, currencyOf, mergeProjectDays, monthForecast, nextMonthStart, projectOfKey, toCostBreakdown, toCostDays } from './costs'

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

describe('toCostBreakdown', () => {
  const group = (service: string, project: string, amount: string) => ({
    Keys: [service, 'project$' + project],
    Metrics: { UnblendedCost: { Amount: amount, Unit: 'USD' } },
  })
  const sum = (days: { total: number }[]) => days.reduce((s, d) => s + d.total, 0)

  it('splits each day by project and service, merging days repeated across pages', () => {
    const { days, projects } = toCostBreakdown([
      { TimePeriod: { Start: '2026-11-09' }, Groups: [group('AWS Amplify', 'command-center', '0.5'), group('AWS Amplify', 'wellbeing-app', '0.25')] },
      { TimePeriod: { Start: '2026-11-08' }, Groups: [group('Amazon Simple Storage Service', 'family-photos', '0.1')] },
      // The next page carries on with Nov 9.
      { TimePeriod: { Start: '2026-11-09' }, Groups: [group('Amazon DynamoDB', 'command-center', '0.02'), group('Tax', '', '0.07')] },
    ])
    expect(projects).toEqual([
      { project: '', days: [{ date: '2026-11-09', total: 0.07, services: { Tax: 0.07 } }] },
      { project: 'command-center', days: [{ date: '2026-11-09', total: 0.52, services: { 'AWS Amplify': 0.5, 'Amazon DynamoDB': 0.02 } }] },
      { project: 'family-photos', days: [{ date: '2026-11-08', total: 0.1, services: { 'Amazon Simple Storage Service': 0.1 } }] },
      { project: 'wellbeing-app', days: [{ date: '2026-11-09', total: 0.25, services: { 'AWS Amplify': 0.25 } }] },
    ])
    expect(days).toEqual([
      { date: '2026-11-08', total: 0.1, services: { 'Amazon Simple Storage Service': 0.1 } },
      { date: '2026-11-09', total: 0.84, services: { 'AWS Amplify': 0.75, 'Amazon DynamoDB': 0.02, Tax: 0.07 } },
    ])
  })

  it('keeps every tag value as its own project, including unknown and look-alike ones', () => {
    const { projects } = toCostBreakdown([
      {
        TimePeriod: { Start: '2026-11-09' },
        Groups: [group('AWS Amplify', 'wellbeing', '0.1'), group('AWS Amplify', 'wellbeing-app', '0.2'), group('AWS Amplify', 'side$quest', '0.3')],
      },
    ])
    expect(projects?.map((p) => p.project)).toEqual(['side$quest', 'wellbeing', 'wellbeing-app'])
  })

  it('reconciles: the account is the sum of its projects, credits and tiny amounts included', () => {
    const { days, projects } = toCostBreakdown([
      {
        TimePeriod: { Start: '2026-11-09' },
        Groups: [
          group('Amazon Elastic Compute Cloud - Compute', '', '1.2345678'),
          group('Amazon Elastic Compute Cloud - Compute', 'command-center', '0.0000049'),
          group('AWS Amplify', 'command-center', '0.3333333'),
          group('Credits', '', '-0.4'),
          group('Credits', 'command-center', '-0.1'),
          group('Tax', 'family-photos', '0.00000001'),
        ],
      },
    ])
    expect(sum(days)).toBeCloseTo(sum(projects!.flatMap((p) => p.days)), 9)
    expect(days[0].total).toBeCloseTo(1.067906, 6)
    expect(days[0].services.Credits).toBe(-0.5)
    // A project whose only charge rounds to nothing isn't listed.
    expect(projects!.map((p) => p.project)).toEqual(['', 'command-center'])
    expect(projects![1].days[0].total).toBeCloseTo(0.233338, 6)
  })

  it('keeps a negative day (credits larger than charges)', () => {
    const { days, projects } = toCostBreakdown([{ TimePeriod: { Start: '2026-11-09' }, Groups: [group('Credits', '', '-2'), group('AWS Amplify', 'x', '0.5')] }])
    expect(days[0].total).toBe(-1.5)
    expect(projects!.find((p) => p.project === '')!.days[0].total).toBe(-2)
  })

  it('handles no results and days without charges', () => {
    expect(toCostBreakdown([])).toEqual({ days: [], projects: [] })
    expect(toCostBreakdown([{ TimePeriod: { Start: '2026-11-10' }, Groups: [] }])).toEqual({
      days: [{ date: '2026-11-10', total: 0, services: {} }],
      projects: [],
    })
  })

  it('has no projects when the results were not grouped by the tag', () => {
    const { days, projects } = toCostBreakdown([
      { TimePeriod: { Start: '2026-11-09' }, Groups: [{ Keys: ['AWS Amplify'], Metrics: { UnblendedCost: { Amount: '1' } } }] },
    ])
    expect(projects).toBeNull()
    expect(days[0].total).toBe(1)
  })

  it('reads the project from a tag key', () => {
    expect(projectOfKey('project$command-center')).toBe('command-center')
    expect(projectOfKey('project$')).toBe('')
    expect(projectOfKey('project$a$b')).toBe('a$b')
    expect(projectOfKey('AWS Amplify')).toBeNull()
    expect(projectOfKey(undefined)).toBeNull()
  })

  it('merges project days into account days', () => {
    expect(
      mergeProjectDays([
        { project: 'a', days: [{ date: '2026-11-02', total: 1, services: { S3: 1 } }] },
        { project: 'b', days: [{ date: '2026-11-01', total: 2, services: { S3: 2 } }, { date: '2026-11-02', total: 0.5, services: { EC2: 0.5 } }] },
      ]),
    ).toEqual([
      { date: '2026-11-01', total: 2, services: { S3: 2 } },
      { date: '2026-11-02', total: 1.5, services: { S3: 1, EC2: 0.5 } },
    ])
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
