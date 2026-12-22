// The rows on More: what each one says at a glance.
import { describe, expect, it } from 'vitest'
import type { Account, Balance, Note, NoteFollowUp, Order, Task } from '../data/types'
import type { AmplifyApp, DeployJob } from './amplifyApps'
import type { CostSnapshot, Instance } from './aws'
import {
  awsHubSummary,
  houseHubSummary,
  netWorthHubSummary,
  notesHubSummary,
  ordersHubSummary,
  pushRowLabel,
} from './moreHub'
import { newResearch } from './notes'
import { railCounts, type RailInput } from './railCounts'

const rail = (over: Partial<RailInput>) =>
  railCounts(
    { tasks: [], briefings: [], research: [], orders: null, instances: null, apps: null, ...over },
    new Date('2026-12-06T09:41:00-05:00'),
  )

const note = (over: Partial<Note>): Note => ({ id: over.id ?? 'n', text: 'x', ...over })

describe('notesHubSummary', () => {
  it('describes the page when there are no notes', () => {
    expect(notesHubSummary([], [])).toEqual({ description: 'Capture ideas and research', status: null })
  })

  it('counts notes, with no status when nothing is new', () => {
    expect(notesHubSummary([note({ id: 'a' })], [])).toEqual({ description: '1 note', status: null })
    expect(notesHubSummary([note({ id: 'a' }), note({ id: 'b' })], [])).toEqual({
      description: '2 notes',
      status: null,
    })
  })

  it('leaves out notes made into tasks', () => {
    expect(notesHubSummary([note({ id: 'a' }), note({ id: 'b', taskId: 't', research: true })], [])).toEqual({
      description: '1 note',
      status: null,
    })
  })

  it('says in the description that research is under way, since that is not something waiting', () => {
    const notes = [note({ id: 'a', research: true }), note({ id: 'b' })]
    expect(notesHubSummary(notes, [])).toEqual({ description: '2 notes, 1 being researched', status: null })
  })

  const findings = note({ id: 'a', research: true, findings: 'f', researchedAt: '2026-12-05T10:00:00Z' })
  const answered = note({
    id: 'b',
    research: true,
    findings: 'f',
    researchedAt: '2026-12-01T10:00:00Z',
    researchSeenAt: '2026-12-02T10:00:00Z',
  })
  const answer: NoteFollowUp = {
    id: 'q',
    noteId: 'b',
    question: 'Why?',
    answer: 'Because',
    answeredAt: '2026-12-04T10:00:00Z',
  }

  it('says what is new: one answer, one piece of research, or how many notes have either', () => {
    expect(notesHubSummary([answered], [answer]).status).toEqual({ words: '1 answer', tone: 'new' })
    expect(notesHubSummary([findings], []).status).toEqual({ words: '1 new', tone: 'new' })
    expect(notesHubSummary([findings, answered, note({ id: 'c', research: true })], [answer])).toEqual({
      description: '3 notes, 1 being researched',
      status: { words: '2 new', tone: 'new' },
    })
  })

  it('counts the same notes as the rail', () => {
    const notes = [
      findings,
      answered,
      note({ id: 'c', taskId: 't', findings: 'f', researchedAt: '2026-12-05T10:00:00Z' }),
    ]
    expect(rail({ research: newResearch(notes, [answer]) }).notes?.text).toBe('2')
    expect(notesHubSummary(notes, [answer]).status?.words).toBe('2 new')
  })
})

const today = '2026-12-06'
const job = (id: string, over: Partial<Task> = {}): Task => ({
  id,
  maintenanceId: id,
  title: id,
  due: null,
  done: false,
  maintenanceArchived: false,
  ...over,
})

describe('houseHubSummary', () => {
  it('offers the import before any Job exists', () => {
    expect(houseHubSummary([{ id: 't', title: 'Plain task', due: today, done: false }], today)).toEqual({
      description: '27 maintenance jobs to import',
      status: null,
    })
  })

  it('says all scheduled when nothing is due and every Job has a date', () => {
    const tasks = [
      job('a', { due: '2026-12-20' }),
      job('b', { due: '2027-04-01' }),
      job('c', { maintenanceArchived: true }),
    ]
    expect(houseHubSummary(tasks, today)).toEqual({ description: '2 active jobs, all scheduled', status: null })
  })

  it('describes what is due today, what needs a date and what is booked, with no status', () => {
    const tasks = [
      job('a', { due: today }),
      job('b', { due: today, dueTime: '09:00', bookingState: 'booked' }),
      job('c'),
      job('d'),
      job('e', { due: '2026-12-20' }),
    ]
    expect(houseHubSummary(tasks, today)).toEqual({
      description: '2 due today, 2 need dates, 1 booked',
      status: null,
    })
    expect(houseHubSummary([job('b', { due: '2026-12-09', bookingState: 'booked' })], today)).toEqual({
      description: '1 active job, 1 booked',
      status: null,
    })
  })

  it('says how many are overdue, once, as the status', () => {
    const tasks = [
      job('a', { due: '2026-12-01' }),
      job('b', { due: today }),
      job('c', { due: '2026-12-09', bookingState: 'booked' }),
      job('d'),
    ]
    expect(houseHubSummary(tasks, today)).toEqual({
      description: '1 due today, 1 needs a date, 1 booked',
      status: { words: '1 overdue', tone: 'late' },
    })
    expect(houseHubSummary([job('a', { due: '2026-12-01' }), job('b', { due: '2026-11-01' })], today)).toEqual({
      description: '2 active jobs',
      status: { words: '2 overdue', tone: 'late' },
    })
  })

  it('leaves archived and completed occurrences out', () => {
    const tasks = [
      job('a', { due: '2026-11-01', maintenanceArchived: true }),
      job('b', { due: '2026-12-20' }),
      { ...job('b'), id: 'b-old', due: '2026-11-01', done: true, doneAt: '2026-11-01' },
    ]
    expect(houseHubSummary(tasks, today)).toEqual({ description: '1 active job, all scheduled', status: null })
  })
})

const order = (o: Partial<Order>): Order => ({ id: o.id ?? 'o', item: 'Desk lamp', status: 'ordered', ...o })

describe('ordersHubSummary', () => {
  it('describes the page before orders are saved on this device', () => {
    expect(ordersHubSummary(null, today)).toEqual({
      description: 'What’s on the way and when it arrives',
      status: null,
    })
  })

  it('says nothing is on the way with no outstanding orders', () => {
    const nothing = { description: 'Nothing on the way', status: null }
    expect(ordersHubSummary([], today)).toEqual(nothing)
    expect(ordersHubSummary([order({ status: 'arrived' })], today)).toEqual(nothing)
  })

  it('describes what is on the way and arriving today, with no status while nothing is late', () => {
    expect(ordersHubSummary([order({ eta: '2026-12-10' })], today)).toEqual({
      description: '1 on the way',
      status: null,
    })
    expect(ordersHubSummary([order({ id: 'a' }), order({ id: 'b', status: 'out_for_delivery' })], today)).toEqual({
      description: '2 on the way, 1 today',
      status: null,
    })
  })

  it('counts late and Delayed orders in the same words as the rail', () => {
    const orders = [
      order({ id: 'a', status: 'ordered', eta: '2026-12-10' }),
      order({ id: 'b', status: 'shipped', eta: '2026-12-01' }),
      order({ id: 'c', status: 'out_for_delivery' }),
      order({ id: 'd', status: 'delayed', eta: '2026-12-20' }),
      order({ id: 'e', status: 'arrived' }),
    ]
    expect(ordersHubSummary(orders, today)).toEqual({
      description: '4 on the way, 1 today',
      status: { words: '2 late', tone: 'late' },
    })
    expect(ordersHubSummary(orders.slice(0, 2), today).status?.words).toBe('1 late')
    expect(rail({ orders }).orders?.text).toBe('2 late')
  })
})

const account = (a: Partial<Account>): Account => ({ id: a.id ?? 'a', name: 'Fidelity 401k', kind: 'retirement', ...a })
const balance = (accountId: string, date: string, amount: number): Balance => ({
  id: `${accountId}:${date}`,
  accountId,
  date,
  amount,
})

describe('netWorthHubSummary', () => {
  it('describes the page before Accounts are saved on this device', () => {
    expect(netWorthHubSummary(null, null, today)).toEqual({
      description: 'What you own and owe',
      status: null,
    })
  })

  it('invites adding the first Account', () => {
    expect(netWorthHubSummary([], [], today)).toEqual({
      description: 'Add what you own and owe',
      status: null,
    })
  })

  it('counts the Accounts that are Out of date, leaving Closed ones out', () => {
    const accounts = [
      account({ id: 'k', name: '401k' }),
      account({ id: 'c', name: 'Checking', kind: 'cash' }),
      account({ id: 'sl', name: 'Student loan', kind: 'debt' }),
      account({ id: 'old', name: 'Old checking', kind: 'cash', closedOn: '2026-07-15' }),
    ]
    const balances = [
      balance('k', '2026-12-01', 268400.5),
      balance('c', '2026-12-01', 12345.67),
      balance('sl', '2026-09-01', 9876.54),
      balance('old', '2026-03-01', 4321),
    ]
    expect(netWorthHubSummary(accounts, balances, today)).toEqual({
      description: 'Amounts hidden here',
      status: { words: '1 out of date', tone: 'outOfDate' },
    })
    expect(netWorthHubSummary(accounts, balances.slice(1), today).status?.words).toBe('2 out of date')
    expect(netWorthHubSummary(accounts.slice(0, 1), balances, today)).toEqual({
      description: 'Amounts hidden here',
      status: null,
    })
  })

  it('marks nothing out of date while this device has Accounts saved but no Balances yet', () => {
    const accounts = [account({ id: 'k', name: '401k' }), account({ id: 'c', name: 'Checking', kind: 'cash' })]
    expect(netWorthHubSummary(accounts, null, today)).toEqual({
      description: 'Amounts hidden here',
      status: null,
    })
  })

  it('never shows a dollar sign or any Balance', () => {
    const accounts = [account({ id: 'k' }), account({ id: 'h', name: 'House', kind: 'property' })]
    const balances = [balance('k', '2026-12-01', 268400.5), balance('h', '2026-12-01', 512000)]
    const text = JSON.stringify(netWorthHubSummary(accounts, balances, today))
    expect(text).not.toContain('$')
    for (const figure of ['268', '400', '512', '780']) expect(text).not.toContain(figure)
    expect(JSON.stringify(netWorthHubSummary(accounts, null, today))).not.toContain('$')
  })
})

const inst = (over: Partial<Instance>): Instance => ({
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
  lastAction: null,
  lastActionAt: null,
  ...over,
})
const deploy = (status: string): DeployJob => ({
  id: '57',
  status,
  commitId: null,
  commitMessage: null,
  startedAt: null,
  endedAt: null,
  jobType: 'RELEASE',
})
const app = (id: string, jobs: DeployJob[]): AmplifyApp => ({
  id,
  region: 'us-east-1',
  name: id,
  repository: null,
  defaultDomain: null,
  productionBranch: 'main',
  jobs,
  branches: [],
})
const cost = (over: Partial<CostSnapshot> = {}): CostSnapshot => ({
  syncedAt: '2026-12-06T12:00:00Z',
  error: null,
  asOf: '2026-12-06',
  currency: 'USD',
  monthForecast: 40,
  days: [
    { date: '2026-11-30', total: 5, services: {} },
    { date: '2026-12-01', total: 20.3, services: {} },
    { date: '2026-12-05', total: 4.5, services: {} },
  ],
  projects: null,
  ...over,
})

describe('awsHubSummary', () => {
  const impaired = inst({ id: 'bad', instanceStatus: 'impaired' })
  const changing = (id: string, state: string) => inst({ id, state, systemStatus: null, instanceStatus: null })

  it('describes the page before anything is saved on this device', () => {
    const page = { description: 'Instances, apps and costs', status: null }
    expect(awsHubSummary(null, null, null)).toEqual(page)
    expect(awsHubSummary(null, [], cost({ asOf: null, days: [] }))).toEqual(page)
  })

  it('joins instances up, deploys and the month so far when all is well', () => {
    const instances = [inst({ id: 'a' }), inst({ id: 'b' }), changing('c', 'stopped')]
    const apps = [app('site', [deploy('SUCCEED'), deploy('FAILED')]), app('new', [])]
    expect(awsHubSummary(instances, apps, cost())).toEqual({
      description: '2 of 3 up, deploys OK, $24.80 so far',
      status: null,
    })
  })

  it('leaves terminated instances out of the count', () => {
    expect(awsHubSummary([inst({ id: 'a' }), changing('b', 'terminated')], null, null).description).toBe('1 of 1 up')
    expect(awsHubSummary([], null, null)).toEqual({ description: 'No instances', status: null })
  })

  it('says in the description what is under way, since that is not a problem', () => {
    const deploying = [app('a', [deploy('RUNNING')]), app('b', [deploy('PENDING')])]
    expect(awsHubSummary(null, deploying, null)).toEqual({ description: '2 deploying', status: null })
    expect(awsHubSummary([changing('a', 'pending'), changing('b', 'stopping')], null, null)).toEqual({
      description: '0 of 2 up, 1 starting, 1 stopping',
      status: null,
    })
  })

  it('names a failed deploy, an unhealthy instance, or both together, in the same words as the rail', () => {
    const failed = [app('a', [deploy('FAILED')]), app('b', [deploy('RUNNING')])]
    const cases = [
      { instances: null, apps: failed, words: '1 failed', description: '1 deploying' },
      { instances: [impaired], apps: null, words: '1 unhealthy', description: '1 of 1 up' },
      { instances: [impaired], apps: failed, words: '2 problems', description: '1 of 1 up, 1 deploying' },
    ]
    for (const { instances, apps, words, description } of cases) {
      expect(awsHubSummary(instances, apps, null)).toEqual({ description, status: { words, tone: 'late' } })
      expect(rail({ instances, apps }).aws?.text).toBe(words)
    }
  })

  it('shows what is saved when only some of it is', () => {
    expect(awsHubSummary(null, [app('a', [deploy('SUCCEED')])], null).description).toBe('Deploys OK')
    expect(awsHubSummary(null, null, cost())).toEqual({ description: '$24.80 so far', status: null })
    expect(awsHubSummary(null, [app('a', [deploy('FAILED')])], null)).toEqual({
      description: 'Instances, apps and costs',
      status: { words: '1 failed', tone: 'late' },
    })
  })
})

describe('pushRowLabel', () => {
  it('says whether push is on or off for this device', () => {
    expect(pushRowLabel('on')).toBe('Push on')
    expect(pushRowLabel('off')).toBe('Push off')
  })

  it('counts notifications blocked on the device as off', () => {
    expect(pushRowLabel('blocked')).toBe('Push off')
  })

  it('just says Settings while checking, when it can’t be verified or isn’t available here', () => {
    expect(pushRowLabel(null)).toBe('Settings')
    expect(pushRowLabel('unverified')).toBe('Settings')
    expect(pushRowLabel('unavailable')).toBe('Settings')
  })
})
