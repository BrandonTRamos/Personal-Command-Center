import { describe, expect, it } from 'vitest'
import {
  barLabel,
  chartBars,
  healthInfo,
  instanceSummary,
  money,
  periodDays,
  periodNote,
  periodTitle,
  serviceBreakdown,
  serviceLabel,
  serviceSlots,
  sortInstances,
  stateInfo,
  sumDays,
  toCostSnapshot,
  uptime,
  type CostSnapshot,
  type InstanceRecord,
} from './aws'

const inst = (over: Partial<InstanceRecord>): InstanceRecord => ({
  id: 'i-1',
  region: 'us-east-1',
  name: null,
  instanceType: 't3.micro',
  state: 'running',
  systemStatus: 'ok',
  instanceStatus: 'ok',
  publicIp: null,
  privateIp: null,
  launchedAt: null,
  platform: null,
  zone: null,
  ...over,
})

describe('instances', () => {
  it('labels states', () => {
    expect(stateInfo('running')).toEqual({ label: 'Running', tone: 'ok' })
    expect(stateInfo('pending')).toEqual({ label: 'Starting', tone: 'busy' })
    expect(stateInfo('stopped')).toEqual({ label: 'Stopped', tone: 'idle' })
    expect(stateInfo('weird')).toEqual({ label: 'Weird', tone: 'idle' })
  })

  it('reads the two status checks only while running', () => {
    expect(healthInfo(inst({}))).toEqual({ label: '2/2 checks passed', tone: 'ok' })
    expect(healthInfo(inst({ instanceStatus: 'impaired' }))).toEqual({ label: '1 of 2 checks failed', tone: 'bad' })
    expect(healthInfo(inst({ systemStatus: 'initializing' }))).toEqual({ label: 'Checks starting', tone: 'busy' })
    expect(healthInfo(inst({ systemStatus: 'insufficient-data' }))?.label).toBe('Checks pending')
    expect(healthInfo(inst({ state: 'stopped', systemStatus: 'not-applicable' }))).toBeNull()
  })

  it('says how long a running instance has been up', () => {
    const now = new Date('2026-11-10T12:00:00Z')
    expect(uptime(inst({ launchedAt: '2026-11-10T11:40:00Z' }), now)).toBe('Up 20 min')
    expect(uptime(inst({ launchedAt: '2026-11-09T12:00:00Z' }), now)).toBe('Up 24 hr')
    expect(uptime(inst({ launchedAt: '2026-11-01T12:00:00Z' }), now)).toBe('Up 9 days')
    expect(uptime(inst({ state: 'stopped', launchedAt: '2026-11-01T12:00:00Z' }), now)).toBeNull()
  })

  it('sorts running first, then by name, and sums up states', () => {
    const list = [
      inst({ id: 'a', name: 'zed', state: 'stopped' }),
      inst({ id: 'b', name: 'web' }),
      inst({ id: 'c', name: 'api' }),
      inst({ id: 'd', state: 'terminated' }),
    ]
    expect(sortInstances(list).map((r) => r.id)).toEqual(['c', 'b', 'a', 'd'])
    expect(instanceSummary(list)).toBe('2 running · 1 stopped')
    expect(instanceSummary([])).toBe('No instances')
  })
})

const snap = (over: Partial<CostSnapshot> = {}): CostSnapshot => ({
  syncedAt: '2026-11-10T12:00:00Z',
  error: null,
  asOf: '2026-11-10',
  currency: 'USD',
  monthForecast: 21.5,
  days: [
    { date: '2026-11-02', total: 1, services: { 'AWS Amplify': 0.8, 'Amazon Route 53': 0.2 } },
    { date: '2026-11-03', total: 1, services: { 'AWS Amplify': 1 } },
    { date: '2026-11-09', total: 2, services: { 'AWS Amplify': 1.5, 'Amazon Simple Storage Service': 0.5 } },
    { date: '2026-11-10', total: 0.1, services: { 'AWS Amplify': 0.1 } },
  ],
  ...over,
})

describe('cost periods', () => {
  it('counts yesterday, the 7 days before today, and the month through today', () => {
    expect(periodDays(snap(), 'yesterday').map((d) => d.date)).toEqual(['2026-11-09'])
    expect(periodDays(snap(), 'week').map((d) => d.date)).toEqual([
      '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-07', '2026-11-08', '2026-11-09',
    ])
    expect(sumDays(periodDays(snap(), 'week'))).toBe(3)
    expect(sumDays(periodDays(snap(), 'month'))).toBeCloseTo(4.1)
    expect(periodDays(snap({ asOf: null }), 'month')).toEqual([])
  })

  it('titles each period', () => {
    expect(periodTitle('2026-11-10', 'yesterday')).toBe('Mon, Nov 9')
    expect(periodTitle('2026-11-10', 'week')).toBe('Nov 3 – 9')
    expect(periodTitle('2026-11-03', 'week')).toBe('Oct 27 – Nov 2')
    expect(periodTitle('2026-11-10', 'month')).toBe('November so far')
  })

  it('notes the forecast or the daily average', () => {
    expect(periodNote(snap(), 'month')).toBe('On track for $21.50 by month end')
    expect(periodNote(snap({ monthForecast: null }), 'month')).toBeNull()
    expect(periodNote(snap(), 'week')).toBe('About $0.43 a day')
    expect(periodNote(snap(), 'yesterday')).toBe('7-day average $0.43 a day')
  })
})

describe('serviceBreakdown', () => {
  it('lists services largest first with their share', () => {
    const rows = serviceBreakdown(periodDays(snap(), 'week'))
    expect(rows.map((r) => [r.label, r.amount, r.share])).toEqual([
      ['Amplify', 2.5, 2.5 / 3],
      ['S3', 0.5, 0.5 / 3],
    ])
  })

  it('folds small and extra services into Other', () => {
    const days = [{ date: 'd', total: 0, services: { A: 3, B: 2, C: 1, D: 0.001, E: 0.004 } }]
    expect(serviceBreakdown(days, 2).map((r) => [r.label, r.amount])).toEqual([
      ['A', 3],
      ['B', 2],
      ['Other', 1.005],
    ])
  })

  it('shortens service names', () => {
    expect(serviceLabel('AWS Amplify')).toBe('Amplify')
    expect(serviceLabel('Amazon Route 53')).toBe('Route 53')
    expect(serviceLabel('Amazon Simple Storage Service')).toBe('S3')
    expect(serviceLabel('EC2 - Other')).toBe('EC2 disks, IPs & other')
    expect(serviceLabel('Tax')).toBe('Tax')
  })
})

describe('serviceSlots', () => {
  it('gives each service a colour by its spend over all fetched days, so switching periods keeps colours', () => {
    const slots = serviceSlots(snap().days)
    expect([...slots]).toEqual([
      ['AWS Amplify', 1],
      ['Amazon Simple Storage Service', 2],
      ['Amazon Route 53', 3],
    ])
    // Yesterday only has Amplify and S3, and they keep their colours.
    expect(serviceBreakdown(periodDays(snap(), 'yesterday'), 6, slots).map((r) => [r.label, r.slot])).toEqual([
      ['Amplify', 1],
      ['S3', 2],
    ])
  })

  it('colours only the first six; the rest and Other are grey', () => {
    const services = Object.fromEntries(['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((n, i) => [n, 7 - i]))
    const days = [{ date: 'd', total: 28, services }]
    const slots = serviceSlots(days)
    expect(slots.get('F')).toBe(6)
    expect(slots.has('G')).toBe(false)
    const rows = serviceBreakdown(days, 7, slots)
    expect(rows.find((r) => r.label === 'G')?.slot).toBeNull()
    expect(serviceBreakdown(days, 2, slots).at(-1)).toMatchObject({ label: 'Other', slot: null })
  })
})

describe('money', () => {
  it('shows cents, and less than a cent as <$0.01', () => {
    expect(money(7.123)).toBe('$7.12')
    expect(money(0.001)).toBe('<$0.01')
    expect(money(0)).toBe('$0.00')
    expect(money(-0.001)).toBe('$0.00')
    expect(money(-1.5)).toBe('-$1.50')
  })
})

describe('chartBars', () => {
  it('shows the whole month for Month, with later days empty and today partial', () => {
    const bars = chartBars(snap(), 'month')
    expect(bars).toHaveLength(30)
    expect(bars[1]).toEqual({ date: '2026-11-02', total: 1, highlight: true, partial: false })
    expect(bars[9]).toEqual({ date: '2026-11-10', total: 0.1, highlight: true, partial: true })
    expect(bars[10].total).toBeNull()
    expect(barLabel(bars, 0)).toBe('1')
    expect(barLabel(bars, 1)).toBeNull()
    expect(barLabel(bars, 4)).toBe('5')
  })

  it('shows the last 7 days otherwise, picking out yesterday', () => {
    const bars = chartBars(snap(), 'yesterday')
    expect(bars.map((b) => b.highlight)).toEqual([false, false, false, false, false, false, true])
    expect(barLabel(bars, 6)).toBe('Mo')
    expect(chartBars(snap(), 'week').every((b) => b.highlight)).toBe(true)
  })
})

describe('toCostSnapshot', () => {
  it('reads the stored row, tolerating damaged days', () => {
    expect(toCostSnapshot({ days: '[{"date":"2026-11-01","total":1,"services":{}}]', asOf: '2026-11-02' }).days).toHaveLength(1)
    expect(toCostSnapshot({ days: 'nope' })).toEqual({
      syncedAt: null,
      error: null,
      asOf: null,
      currency: 'USD',
      days: [],
      monthForecast: null,
    })
  })
})
