import { describe, expect, it } from 'vitest'
import type { Account, Balance } from '../data/types'
import { axisMoney, changeLine, chartGeometry, nearestPoint, netWorthChange, netWorthChart, periodStart, pointLabel, type ChartPoint } from './netWorthChart'

const account = (a: Partial<Account>): Account => ({ id: a.id ?? 'a', name: 'Fidelity 401k', kind: 'retirement', ...a })
const balance = (accountId: string, date: string, amount: number): Balance => ({ id: `${accountId}:${date}`, accountId, date, amount })
const today = '2026-11-26'

describe('netWorthChart', () => {
  const accounts = [account({ id: 'k' }), account({ id: 'm', name: 'Mortgage', kind: 'debt' })]
  const balances = [
    balance('k', '2025-06-01', 100_000),
    balance('k', '2026-03-01', 120_000),
    balance('m', '2026-03-01', 50_000),
    balance('k', '2026-10-01', 130_000),
    balance('m', '2026-10-15', 48_000),
  ]

  it('has a point at the start of the period, one per day a Balance was recorded, and today', () => {
    expect(netWorthChart(accounts, balances, '1y', today)).toEqual([
      { date: '2025-11-26', netWorth: 100_000 },
      { date: '2026-03-01', netWorth: 70_000 },
      { date: '2026-10-01', netWorth: 80_000 },
      { date: '2026-10-15', netWorth: 82_000 },
      { date: '2026-11-26', netWorth: 82_000 },
    ])
  })

  it('starts "All" at the earliest Balance', () => {
    expect(netWorthChart(accounts, balances, 'all', today).map((p) => p.date)).toEqual(['2025-06-01', '2026-03-01', '2026-10-01', '2026-10-15', today])
  })

  it('starts 3 months back, leaving earlier Balance days out but counting them', () => {
    expect(netWorthChart(accounts, balances, '3m', today)).toEqual([
      { date: '2026-08-26', netWorth: 70_000 },
      { date: '2026-10-01', netWorth: 80_000 },
      { date: '2026-10-15', netWorth: 82_000 },
      { date: today, netWorth: 82_000 },
    ])
  })

  it('starts no earlier than the first Balance, so a short history doesn’t climb from nothing', () => {
    const recent = [balance('k', '2026-09-01', 100_000), balance('k', '2026-11-01', 105_000)]
    expect(netWorthChart(accounts, recent, '1y', today)).toEqual([
      { date: '2026-09-01', netWorth: 100_000 },
      { date: '2026-11-01', netWorth: 105_000 },
      { date: today, netWorth: 105_000 },
    ])
  })

  it('ignores the days of Balances whose Account is gone', () => {
    const withOrphan = [...balances, balance('gone', '2026-07-04', 5_000), balance('gone', '2024-01-01', 5_000)]
    expect(netWorthChart(accounts, withOrphan, 'all', today)).toEqual(netWorthChart(accounts, balances, 'all', today))
  })

  it('is one point, today, with no Balances', () => {
    expect(netWorthChart(accounts, [], '1y', today)).toEqual([{ date: today, netWorth: 0 }])
  })

  it('draws no jump for an Account added late with a backdated first Balance', () => {
    const late = account({ id: 'h', name: 'House', kind: 'property', createdAt: '2026-11-20T12:00:00.000Z' })
    const steady = [balance('k', '2025-01-01', 100_000), balance('k', '2026-06-01', 100_000)]
    const points = netWorthChart([...accounts, late], [...steady, balance('h', '2025-01-01', 400_000)], '1y', today)
    expect(points.map((p) => p.netWorth)).toEqual([500_000, 500_000, 500_000])
  })
})

describe('periodStart', () => {
  it('goes back 3 months or a year, clamped to the end of a shorter month', () => {
    expect(periodStart('3m', '2026-05-31')).toBe('2026-02-28')
    expect(periodStart('3m', '2026-02-15')).toBe('2025-11-15')
    expect(periodStart('1y', '2028-02-29')).toBe('2027-02-28')
  })
})

describe('the change line', () => {
  const points = (from: [string, number], to: number): ChartPoint[] => [
    { date: from[0], netWorth: from[1] },
    { date: '2026-11-01', netWorth: 1 },
    { date: today, netWorth: to },
  ]
  const line = (from: [string, number], to: number) => changeLine(netWorthChange(points(from, to)), today)

  it('says how much Net worth went up since the start of the period, in dollars and percent', () => {
    expect(netWorthChange(points(['2026-10-26', 800_000], 812_000))).toEqual({ amount: 12_000, percent: 0.015, since: '2026-10-26' })
    expect(line(['2026-10-26', 800_000], 812_000)).toBe('Up $12,000 (1.5%) since Oct 26')
    expect(line(['2026-08-26', 826_667], 839_067.5)).toBe('Up $12,400.50 (1.5%) since Aug 26')
  })

  it('says Down for a fall, and gives the year when the start isn’t this year', () => {
    expect(line(['2025-11-26', 400_000], 396_000)).toBe('Down $4,000 (1%) since Nov 26, 2025')
  })

  it('leaves out the percentage when the starting figure is zero or negative', () => {
    expect(netWorthChange(points(['2026-10-26', 0], 5_000))).toEqual({ amount: 5_000, percent: null, since: '2026-10-26' })
    expect(line(['2026-10-26', 0], 5_000)).toBe('Up $5,000 since Oct 26')
    expect(line(['2026-10-26', -20_000], -15_000)).toBe('Up $5,000 since Oct 26')
    expect(line(['2026-10-26', -20_000], -25_000)).toBe('Down $5,000 since Oct 26')
  })

  it('says when nothing changed, and is nothing with only today to compare', () => {
    expect(line(['2026-10-26', 1_000], 1_000)).toBe('No change since Oct 26')
    expect(netWorthChange([{ date: today, netWorth: 1_000 }])).toBeNull()
    expect(changeLine(null, today)).toBe('')
  })
})

describe('the chart’s geometry', () => {
  const size = { width: 200, height: 100 }
  const line: ChartPoint[] = [
    { date: '2026-01-01', netWorth: 100 },
    { date: '2026-01-11', netWorth: 300 },
    { date: '2026-01-21', netWorth: 200 },
  ]

  it('places points by date across the width and by Net worth between round gridlines', () => {
    const g = chartGeometry(line, size)
    expect(g.points.map(({ x, y }) => [x, y])).toEqual([
      [0, 100],
      [100, 0],
      [200, 50],
    ])
    expect(g.ticks).toEqual([
      { value: 100, y: 100, label: '$100' },
      { value: 200, y: 50, label: '$200' },
      { value: 300, y: 0, label: '$300' },
    ])
  })

  it('spaces points by time, not by count, across a DST change', () => {
    const g = chartGeometry(
      [
        { date: '2026-03-01', netWorth: 1 },
        { date: '2026-03-09', netWorth: 2 },
        { date: '2026-03-11', netWorth: 3 },
      ],
      { width: 100, height: 100 },
    )
    expect(g.points.map((p) => p.x)).toEqual([0, 80, 100])
  })

  it('puts a flat line in the middle with gridlines around it', () => {
    const g = chartGeometry(
      [
        { date: '2026-01-01', netWorth: 500_000 },
        { date: '2026-02-01', netWorth: 500_000 },
      ],
      size,
    )
    expect(g.points.map((p) => p.y)).toEqual([50, 50])
    expect(g.ticks[0].value).toBeLessThan(500_000)
    expect(g.ticks[g.ticks.length - 1].value).toBeGreaterThan(500_000)
  })

  it('finds the point nearest a spot on the chart, for the readout', () => {
    const g = chartGeometry(line, size)
    expect([-5, 49, 51, 160, 500].map((x) => nearestPoint(g, x))).toEqual([0, 0, 1, 2, 2])
  })
})

describe('chart labels', () => {
  it('shortens axis amounts', () => {
    expect([812_400, 1_250_000, 0, -40_000, 2_500].map(axisMoney)).toEqual(['$812.4K', '$1.25M', '$0', '-$40K', '$2.5K'])
  })

  it('gives a point’s day and Net worth, with the year when it isn’t this year', () => {
    expect(pointLabel({ date: '2026-11-24', netWorth: 812_400 }, today)).toBe('Tue, Nov 24 · $812,400')
    expect(pointLabel({ date: '2025-12-26', netWorth: -1_000.5 }, today)).toBe('Fri, Dec 26, 2025 · -$1,000.50')
  })
})
