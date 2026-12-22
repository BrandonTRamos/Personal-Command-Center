import { describe, expect, it } from 'vitest'
import type { Account, Balance } from '../data/types'
import { netWorthHistory, netWorthOn } from './netWorth'
import {
  axisMoney,
  changeLine,
  chartGeometry,
  heroChange,
  historyStart,
  nearestPoint,
  netWorthChange,
  netWorthChart,
  PERIODS,
  periodStart,
  pointLabel,
  type ChartPoint,
} from './netWorthChart'

const account = (a: Partial<Account>): Account => ({ id: a.id ?? 'a', name: 'Fidelity 401k', kind: 'retirement', ...a })
const balance = (accountId: string, date: string, amount: number): Balance => ({
  id: `${accountId}:${date}`,
  accountId,
  date,
  amount,
})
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

  it('keeps cents, tie order, carry-forward and closing dates when walking unordered records', () => {
    const list = [...accounts, account({ id: 'c', kind: 'cash', closedOn: '2026-10-01' })]
    const rows = [
      balance('k', '2026-10-01', 125.31),
      ...balances,
      balance('c', '2025-06-01', 1.02),
      balance('gone', today, 99),
    ]
    const days = ['2025-05-01', '2025-12-31', '2026-09-01', '2026-10-01', today]
    expect(netWorthHistory(list, rows, days)).toEqual(
      days.map((date) => ({ date, netWorth: netWorthOn(list, rows, date).netWorth })),
    )
    expect(rows[0].amount).toBe(125.31)
  })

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
    expect(netWorthChart(accounts, balances, 'all', today).map((p) => p.date)).toEqual([
      '2025-06-01',
      '2026-03-01',
      '2026-10-01',
      '2026-10-15',
      today,
    ])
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

  describe('with a tracking start date', () => {
    it('starts on the configured start date while carrying forward earlier Balances (Nov 26-27 setup)', () => {
      const nov29 = '2026-11-29'
      const setupAccounts = [
        account({ id: 'a1', name: '401k', kind: 'retirement' }),
        account({ id: 'a2', name: 'Checking', kind: 'cash' }),
        account({ id: 'a3', name: 'Brokerage', kind: 'investments' }),
      ]
      const setupBalances = [
        balance('a1', '2026-11-26', 2_000_000),
        balance('a2', '2026-11-26', 156_980.2),
        balance('a3', '2026-11-27', 224_518.35),
        balance('a2', '2026-11-28', 157_980.2),
      ]
      // Without startDate, the chart starts on Nov 26 and shows an artificial jump when a3 is added on Nov 27.
      const withoutFloor = netWorthChart(setupAccounts, setupBalances, '1y', nov29)
      expect(withoutFloor[0]).toEqual({ date: '2026-11-26', netWorth: 2_156_980.2 })

      // With startDate = 2026-11-27, Nov 26 is omitted as a point, but a1 and a2 carry forward into Nov 27.
      for (const period of ['3m', '1y', 'all'] as const) {
        const points = netWorthChart(setupAccounts, setupBalances, period, nov29, '2026-11-27')
        expect(points).toEqual([
          { date: '2026-11-27', netWorth: 2_381_498.55 },
          { date: '2026-11-28', netWorth: 2_382_498.55 },
          { date: '2026-11-29', netWorth: 2_382_498.55 },
        ])
        expect(changeLine(netWorthChange(points), nov29)).toBe('Up $1,000 (0%) since Nov 27')
      }
    })

    it('lets shorter periods start after startDate while clamping longer periods and All to startDate', () => {
      const later = '2027-06-01'
      const multiBalances = [
        balance('k', '2026-11-26', 100_000),
        balance('k', '2026-11-27', 120_000),
        balance('k', '2027-02-01', 125_000),
        balance('k', '2027-04-01', 130_000),
      ]
      expect(netWorthChart(accounts, multiBalances, '3m', later, '2026-11-27')).toEqual([
        { date: '2027-03-01', netWorth: 125_000 },
        { date: '2027-04-01', netWorth: 130_000 },
        { date: '2027-06-01', netWorth: 130_000 },
      ])
      expect(netWorthChart(accounts, multiBalances, '1y', later, '2026-11-27').map((p) => p.date)).toEqual([
        '2026-11-27',
        '2027-02-01',
        '2027-04-01',
        '2027-06-01',
      ])
      expect(netWorthChart(accounts, multiBalances, 'all', later, '2026-11-27').map((p) => p.date)).toEqual([
        '2026-11-27',
        '2027-02-01',
        '2027-04-01',
        '2027-06-01',
      ])
    })

    it('never starts before the first Balance when all Balances are after startDate', () => {
      const dec15 = '2026-12-15'
      const afterStart = [balance('k', '2026-12-01', 100_000), balance('k', '2026-12-10', 105_000)]
      for (const period of ['3m', '1y', 'all'] as const) {
        expect(netWorthChart(accounts, afterStart, period, dec15, '2026-11-27')).toEqual([
          { date: '2026-12-01', netWorth: 100_000 },
          { date: '2026-12-10', netWorth: 105_000 },
          { date: dec15, netWorth: 105_000 },
        ])
      }
    })

    it('degrades gracefully to a single point (no change line) when startDate is today or later', () => {
      for (const startDate of [today, '2026-12-01']) {
        for (const period of ['3m', '1y', 'all'] as const) {
          const points = netWorthChart(accounts, balances, period, today, startDate)
          expect(points).toEqual([{ date: today, netWorth: 82_000 }])
          expect(netWorthChange(points)).toBeNull()
          expect(changeLine(netWorthChange(points), today)).toBe('')
        }
      }
    })

    it('carries forward earlier Balances when startDate is after all Balances but before today', () => {
      const nov29 = '2026-11-29'
      const onlyNov26 = [balance('k', '2026-11-26', 250_000)]
      const points = netWorthChart(accounts, onlyNov26, '1y', nov29, '2026-11-27')
      expect(points).toEqual([
        { date: '2026-11-27', netWorth: 250_000 },
        { date: nov29, netWorth: 250_000 },
      ])
      expect(changeLine(netWorthChange(points), nov29)).toBe('No change since Nov 27')
    })

    it('stays a single point at today when there are no Balances at all', () => {
      expect(netWorthChart(accounts, [], '1y', '2026-11-29', '2026-11-27')).toEqual([
        { date: '2026-11-29', netWorth: 0 },
      ])
      expect(historyStart(accounts, [], '2026-11-29', '2026-11-27')).toBeUndefined()
    })

    it('leaves out closing days earlier than startDate while keeping ones after it', () => {
      const closedBefore = account({ id: 'old', name: 'Old', kind: 'cash', closedOn: '2026-09-15' })
      const closedAfter = account({ id: 'recent', name: 'Recent', kind: 'cash', closedOn: '2026-11-10' })
      const b = [
        balance('k', '2026-08-01', 100_000),
        balance('old', '2026-08-01', 5_000),
        balance('recent', '2026-08-01', 10_000),
      ]
      expect(netWorthChart([...accounts, closedBefore, closedAfter], b, 'all', today, '2026-10-01')).toEqual([
        { date: '2026-10-01', netWorth: 110_000 },
        { date: '2026-11-10', netWorth: 100_000 },
        { date: today, netWorth: 100_000 },
      ])
    })

    it('ignores null, undefined or invalid startDate', () => {
      expect(netWorthChart(accounts, balances, 'all', today, null)).toEqual(
        netWorthChart(accounts, balances, 'all', today),
      )
      expect(netWorthChart(accounts, balances, 'all', today, 'not-a-date')).toEqual(
        netWorthChart(accounts, balances, 'all', today),
      )
    })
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
    expect(netWorthChange(points(['2026-10-26', 800_000], 812_000))).toEqual({
      amount: 12_000,
      percent: 0.015,
      since: '2026-10-26',
    })
    expect(line(['2026-10-26', 800_000], 812_000)).toBe('Up $12,000 (1.5%) since Oct 26')
    expect(line(['2026-08-26', 826_667], 839_067.5)).toBe('Up $12,400.50 (1.5%) since Aug 26')
  })

  it('says Down for a fall, and gives the year when the start isn’t this year', () => {
    expect(line(['2025-11-26', 400_000], 396_000)).toBe('Down $4,000 (1%) since Nov 26, 2025')
  })

  it('leaves out the percentage when the starting figure is zero or negative', () => {
    expect(netWorthChange(points(['2026-10-26', 0], 5_000))).toEqual({
      amount: 5_000,
      percent: null,
      since: '2026-10-26',
    })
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

describe('the period switch', () => {
  it('has a short label for each period, for the switch beside the figure', () => {
    expect(PERIODS.map((p) => [p.id, p.label, p.shortLabel])).toEqual([
      ['3m', '3 months', '3M'],
      ['1y', '1 year', '1Y'],
      ['all', 'All', 'All'],
    ])
  })
})

describe('the hero’s change line', () => {
  it('says Up for a rise, with the amount, percent and the day it starts', () => {
    expect(heroChange({ amount: 12_400, percent: 0.025, since: '2026-10-26' }, today)).toEqual({
      direction: 'up',
      text: 'Up $12,400 (2.5%)',
      since: 'since Oct 26',
      ariaLabel: 'Up $12,400 (2.5%) since Oct 26',
    })
  })

  it('says Down for a fall, and gives the year when the start isn’t this year', () => {
    expect(heroChange({ amount: -4_000, percent: -0.01, since: '2025-11-26' }, today)).toEqual({
      direction: 'down',
      text: 'Down $4,000 (1%)',
      since: 'since Nov 26, 2025',
      ariaLabel: 'Down $4,000 (1%) since Nov 26, 2025',
    })
  })

  it('leaves out the percentage when the starting figure is zero or negative', () => {
    expect(heroChange({ amount: 5_000, percent: null, since: '2026-10-26' }, today)?.text).toBe('Up $5,000')
    expect(heroChange({ amount: -5_000, percent: null, since: '2026-10-26' }, today)?.text).toBe('Down $5,000')
  })

  it('says when nothing changed, and is nothing with only today to compare', () => {
    expect(heroChange({ amount: 0, percent: 0, since: '2026-10-26' }, today)).toEqual({
      direction: 'flat',
      text: 'No change',
      since: 'since Oct 26',
      ariaLabel: 'No change since Oct 26',
    })
    expect(heroChange(null, today)).toBeNull()
  })

  it('shows dots for the amount with amounts hidden, keeping the percent and the day', () => {
    const hidden = heroChange({ amount: 7_100, percent: 0.014, since: '2026-09-06' }, today, true)
    expect(hidden).toEqual({
      direction: 'up',
      text: 'Up •••• (1.4%)',
      since: 'since Sep 6',
      ariaLabel: 'Up, amount hidden (1.4%) since Sep 6',
    })
    expect(hidden?.text).not.toContain('$')
  })

  it('says "amount hidden" to screen readers instead of reading out the dots', () => {
    expect(heroChange({ amount: -4_000, percent: -0.01, since: '2026-10-26' }, today, true)?.ariaLabel).toBe(
      'Down, amount hidden (1%) since Oct 26',
    )
    expect(heroChange({ amount: 5_000, percent: null, since: '2026-10-26' }, today, true)?.ariaLabel).toBe(
      'Up, amount hidden since Oct 26',
    )
    expect(heroChange({ amount: 0, percent: 0, since: '2026-10-26' }, today, true)?.ariaLabel).toBe(
      'No change since Oct 26',
    )
  })
})

describe('the chart’s geometry', () => {
  const size = { width: 200, height: 100 }
  const line: ChartPoint[] = [
    { date: '2026-01-01', netWorth: 100 },
    { date: '2026-01-11', netWorth: 300 },
    { date: '2026-01-21', netWorth: 200 },
  ]

  it('places points by date across the width and by Net worth, with room above and below', () => {
    const g = chartGeometry(line, size)
    expect(g.points.map(({ x, y }) => [x, y])).toEqual([
      [0, 87.5],
      [100, 12.5],
      [200, 50],
    ])
    expect(g.ticks).toEqual([
      { value: 100, y: 87.5, label: '$100' },
      { value: 200, y: 50, label: '$200' },
      { value: 300, y: 12.5, label: '$300' },
    ])
  })

  it('draws only the round amounts beside the line, and always at least two', () => {
    const g = chartGeometry(
      [
        { date: '2026-01-01', netWorth: 424_100 },
        { date: '2026-12-11', netWorth: 484_378.73 },
      ],
      size,
    )
    expect(g.ticks.map((t) => t.label)).toEqual(['$425K', '$450K', '$475K'])
    for (let high = 101; high < 400; high++) {
      const { ticks } = chartGeometry(
        [
          { date: '2026-01-01', netWorth: 100 },
          { date: '2026-01-02', netWorth: high },
        ],
        size,
      )
      expect(ticks.length, `100 to ${high}`).toBeGreaterThan(1)
      expect(ticks.every((t) => t.y >= 0 && t.y <= size.height)).toBe(true)
    }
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
    // Exact midpoint between two points keeps the earlier point.
    expect(nearestPoint(g, (g.points[0].x + g.points[1].x) / 2)).toBe(0)
  })
})

describe('chart labels', () => {
  it('shortens axis amounts', () => {
    expect([812_400, 1_250_000, 0, -40_000, 2_500].map(axisMoney)).toEqual([
      '$812.4K',
      '$1.25M',
      '$0',
      '-$40K',
      '$2.5K',
    ])
  })

  it('gives a point’s day and Net worth, with the year when it isn’t this year', () => {
    expect(pointLabel({ date: '2026-11-24', netWorth: 812_400 }, today)).toBe('Tue, Nov 24 · $812,400')
    expect(pointLabel({ date: '2025-12-26', netWorth: -1_000.5 }, today)).toBe('Fri, Dec 26, 2025 · -$1,000.50')
  })
})
