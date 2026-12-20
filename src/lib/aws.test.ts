import { describe, expect, it } from 'vitest'
import { mergeProjectDays, type ProjectCosts } from '../../amplify/functions/aws-monitor/costs'
import { mockCosts } from '../data/mockAws'
import {
  barLabel,
  chartBars,
  fromSavedCost,
  projectLabel,
  projectOptions,
  projectView,
  toProjects,
  confirmFor,
  isChanging,
  lastActionLabel,
  stoppedSince,
  toInstance,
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
  controllable: false,
  elasticIp: false,
  autoScalingGroup: null,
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
  projects: null,
  ...over,
})

describe('instance controls', () => {
  it('reads the last action from a row, ignoring anything unknown', () => {
    const row = { ...inst({}), lastAction: 'stop', lastActionAt: '2026-11-10T14:14:00.000Z', createdAt: 'x' }
    expect(toInstance(row)).toEqual({ ...inst({}), lastAction: 'stop', lastActionAt: '2026-11-10T14:14:00.000Z' })
    expect(toInstance({ ...inst({}), lastAction: 'terminate' }).lastAction).toBeNull()
    expect(toInstance({ id: 'i-1', region: 'us-east-1', state: 'stopped' })).toMatchObject({
      controllable: false,
      lastAction: null,
      lastActionAt: null,
    })
  })

  it('knows which states are still changing', () => {
    expect(['pending', 'stopping', 'shutting-down'].every(isChanging)).toBe(true)
    expect(['running', 'stopped', 'terminated'].some(isChanging)).toBe(false)
  })

  it('says how long ago an instance was stopped from here', () => {
    const now = new Date('2026-11-10T14:16:00.000Z')
    const at = '2026-11-10T14:14:00.000Z'
    expect(stoppedSince({ state: 'stopped', lastAction: 'stop', lastActionAt: at }, now)).toBe('Stopped 2 min ago')
    expect(stoppedSince({ state: 'stopping', lastAction: 'stop', lastActionAt: at }, now)).toBeNull()
    expect(stoppedSince({ state: 'stopped', lastAction: 'start', lastActionAt: at }, now)).toBeNull()
    expect(stoppedSince({ state: 'stopped', lastAction: null, lastActionAt: null }, now)).toBeNull()
  })

  it('labels the last action with its day and time (New York)', () => {
    const now = new Date(2026, 10, 10, 15, 0)
    expect(
      lastActionLabel({ lastAction: 'stop', lastActionAt: new Date(2026, 10, 10, 9, 14).toISOString() }, now),
    ).toBe('Stopped from Command Center · Today 9:14 AM')
    expect(
      lastActionLabel({ lastAction: 'start', lastActionAt: new Date(2026, 10, 9, 18, 0).toISOString() }, now),
    ).toBe('Started from Command Center · Yesterday 6 PM')
    expect(
      lastActionLabel({ lastAction: 'reboot', lastActionAt: new Date(2026, 10, 5, 7, 5).toISOString() }, now),
    ).toBe('Rebooted from Command Center · Thu, Nov 5 7:05 AM')
    expect(lastActionLabel({ lastAction: null, lastActionAt: null }, now)).toBeNull()
  })

  it('asks before Stop and Reboot, warning about a changing IP and Auto Scaling', () => {
    const web = inst({ name: 'web', publicIp: '3.3.3.3' })
    expect(confirmFor(web, 'start')).toBeNull()
    expect(confirmFor(web, 'stop')).toEqual({
      title: 'Stop web?',
      message:
        'It will shut down. Anything running on it stops, and you can start it again from here. Its public IP (3.3.3.3) will change when it starts again.',
      confirmLabel: 'Stop',
    })
    expect(confirmFor({ ...web, elasticIp: true }, 'stop')?.message).not.toMatch(/public IP/)
    expect(confirmFor(inst({ autoScalingGroup: 'web-asg' }), 'stop')).toMatchObject({
      title: 'Stop i-1?',
      message: expect.stringContaining('Auto Scaling group web-asg'),
    })
    expect(confirmFor(web, 'reboot')).toMatchObject({ title: 'Reboot web?', confirmLabel: 'Reboot' })
  })
})

describe('cost periods', () => {
  it('counts yesterday, the 7 days before today, and the month through today', () => {
    expect(periodDays(snap(), 'yesterday').map((d) => d.date)).toEqual(['2026-11-09'])
    expect(periodDays(snap(), 'week').map((d) => d.date)).toEqual([
      '2026-11-03',
      '2026-11-04',
      '2026-11-05',
      '2026-11-06',
      '2026-11-07',
      '2026-11-08',
      '2026-11-09',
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
    expect(
      toCostSnapshot({ days: '[{"date":"2026-11-01","total":1,"services":{}}]', asOf: '2026-11-02' }).days,
    ).toHaveLength(1)
    expect(toCostSnapshot({ days: 'nope' })).toEqual({
      syncedAt: null,
      error: null,
      asOf: null,
      currency: 'USD',
      days: [],
      monthForecast: null,
      projects: null,
    })
  })

  it('reads project costs, telling missing or damaged ones (not available) from none at all', () => {
    const row = { days: '[]', asOf: '2026-11-10' }
    // A row written before projects were fetched: not available, not all Unallocated.
    expect(toCostSnapshot(row).projects).toBeNull()
    expect(toCostSnapshot({ ...row, projects: null }).projects).toBeNull()
    expect(toCostSnapshot({ ...row, projects: 'nope' }).projects).toBeNull()
    expect(toCostSnapshot({ ...row, projects: '{"project":"a"}' }).projects).toBeNull()
    expect(toCostSnapshot({ ...row, projects: '[{"project":"a","days":[{"date":"2026-11-01"}]}]' }).projects).toBeNull()
    expect(toCostSnapshot({ ...row, projects: '[]' }).projects).toEqual([])
    const good = [{ project: '', days: [{ date: '2026-11-01', total: 1, services: { Tax: 1 } }] }]
    expect(toCostSnapshot({ ...row, projects: JSON.stringify(good) }).projects).toEqual(good)
    expect(toProjects(good)).toEqual(good)
  })

  it('reads a copy saved on the device by an older app version', () => {
    const { projects: _, ...old } = snap()
    expect(fromSavedCost(old as CostSnapshot).projects).toBeNull()
    expect(fromSavedCost(snap({ projects: [] })).projects).toEqual([])
  })
})

// The same days as snap(), split between two projects.
const projects: ProjectCosts[] = [
  {
    project: 'command-center',
    days: [
      { date: '2026-11-02', total: 0.8, services: { 'AWS Amplify': 0.8 } },
      { date: '2026-11-09', total: 1.5, services: { 'AWS Amplify': 1.5 } },
      { date: '2026-11-10', total: 0.1, services: { 'AWS Amplify': 0.1 } },
    ],
  },
  {
    project: '',
    days: [
      { date: '2026-11-02', total: 0.2, services: { 'Amazon Route 53': 0.2 } },
      { date: '2026-11-03', total: 1, services: { 'AWS Amplify': 1 } },
      { date: '2026-11-09', total: 0.5, services: { 'Amazon Simple Storage Service': 0.5 } },
    ],
  },
]

describe('costs by project', () => {
  it('labels projects, keeping unknown tag values and look-alikes apart', () => {
    expect(projectLabel('command-center')).toBe('Command Center')
    expect(projectLabel('wellbeing-app')).toBe('Wellbeing App')
    expect(projectLabel('wellbeing')).toBe('Wellbeing')
    expect(projectLabel('family-photos')).toBe('Family Photos')
    expect(projectLabel('')).toBe('Unallocated')
    expect(projectLabel('side-quest')).toBe('side-quest')
  })

  it('offers the projects in the data by spend, Unallocated last', () => {
    const day = (total: number) => [{ date: '2026-11-09', total, services: { S3: total } }]
    const options = projectOptions(
      snap({
        projects: [
          { project: '', days: day(9) },
          { project: 'wellbeing', days: day(0.1) },
          { project: 'wellbeing-app', days: day(2) },
          { project: 'side-quest', days: day(3) },
          // Unknown value spelled like a known project's name: both get their tag value.
          { project: 'Command Center', days: day(1) },
          { project: 'command-center', days: day(1) },
        ],
      }),
    )
    expect(options.map((o) => o.label)).toEqual([
      'side-quest',
      'Wellbeing App',
      'Command Center (Command Center)',
      'Command Center (command-center)',
      'Wellbeing',
      'Unallocated',
    ])
    expect(projectOptions(snap())).toEqual([])
  })

  it("shows a project's own total, bars and services for each period", () => {
    const cost = snap({ projects })
    const view = projectView(cost, 'command-center')!
    expect(sumDays(periodDays(view, 'yesterday'))).toBe(1.5)
    expect(sumDays(periodDays(view, 'week'))).toBe(1.5)
    expect(sumDays(periodDays(view, 'month'))).toBeCloseTo(2.4)
    expect(
      chartBars(view, 'month')
        .slice(0, 3)
        .map((b) => b.total),
    ).toEqual([0, 0.8, 0])
    expect(serviceBreakdown(periodDays(view, 'month')).map((s) => s.name)).toEqual(['AWS Amplify'])
    const unallocated = projectView(cost, '')!
    expect(sumDays(periodDays(unallocated, 'month'))).toBeCloseTo(1.7)
    expect(serviceBreakdown(periodDays(unallocated, 'week')).map((s) => s.name)).toEqual([
      'AWS Amplify',
      'Amazon Simple Storage Service',
    ])
  })

  it('adds up to the whole account (All projects)', () => {
    const cost = snap({ projects })
    expect(projectView(cost, null)).toBe(cost)
    for (const period of ['yesterday', 'week', 'month'] as const) {
      const parts = projects.map((p) => sumDays(periodDays(projectView(cost, p.project)!, period)))
      expect(parts.reduce((s, n) => s + n, 0)).toBeCloseTo(sumDays(periodDays(cost, period)), 9)
    }
  })

  it('counts UTC week and month boundaries the same way for a project', () => {
    const view = projectView(
      snap({
        asOf: '2026-11-03',
        projects: [
          {
            project: 'a',
            days: [
              { date: '2026-10-26', total: 8, services: { S3: 8 } },
              { date: '2026-10-31', total: 1, services: { S3: 1 } },
              { date: '2026-11-01', total: 2, services: { S3: 2 } },
              { date: '2026-11-03', total: 4, services: { S3: 4 } },
            ],
          },
        ],
      }),
      'a',
    )!
    expect(sumDays(periodDays(view, 'week'))).toBe(3)
    expect(sumDays(periodDays(view, 'month'))).toBe(6)
    expect(sumDays(periodDays(view, 'yesterday'))).toBe(0)
  })

  it("never shows the account's forecast for a project", () => {
    const cost = snap({ projects })
    const view = projectView(cost, 'command-center')!
    expect(view.monthForecast).toBeNull()
    // Its daily average this month, before today (2.3 over Nov 1–9).
    expect(periodNote(view, 'month', false)).toBe('About $0.26 a day so far')
    expect(periodNote(view, 'week', false)).toBe('About $0.21 a day')
    expect(periodNote(snap({ asOf: '2026-11-01', projects }), 'month', false)).toBeNull()
    expect(periodNote(cost, 'month')).toBe('On track for $21.50 by month end')
  })

  it('has no view for a project that is missing or not available', () => {
    expect(projectView(snap({ projects }), 'family-photos')).toBeNull()
    expect(projectView(snap(), 'command-center')).toBeNull()
  })

  it('demo data: projects add up to the account, with Unallocated and differing services', () => {
    const cost = mockCosts(new Date('2026-11-10T15:00:00Z'))
    expect(cost.projects!.map((p) => p.project)).toContain('')
    expect(mergeProjectDays(cost.projects!)).toEqual(cost.days)
    const services = (p: string) =>
      serviceBreakdown(projectView(cost, p)!.days, 99)
        .map((s) => s.name)
        .sort()
    expect(services('command-center')).not.toEqual(services('family-photos'))
  })
})
