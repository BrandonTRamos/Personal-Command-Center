// The More hub's tiles: what each one says at a glance.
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

const note = (over: Partial<Note>): Note => ({ id: over.id ?? 'n', text: 'x', ...over })

describe('notesHubSummary', () => {
  it('invites capturing ideas when there are no notes', () => {
    expect(notesHubSummary([], [])).toEqual({ subtitle: 'Capture ideas and research', badge: null })
  })

  it('counts notes, with no badge when nothing is researching or new', () => {
    expect(notesHubSummary([note({ id: 'a' })], [])).toEqual({ subtitle: '1 note', badge: null })
    expect(notesHubSummary([note({ id: 'a' }), note({ id: 'b' })], [])).toEqual({ subtitle: '2 notes', badge: null })
  })

  it('leaves out notes made into tasks', () => {
    expect(notesHubSummary([note({ id: 'a' }), note({ id: 'b', taskId: 't', research: true })], [])).toEqual({
      subtitle: '1 note',
      badge: null,
    })
  })

  it('shows research still to come', () => {
    const notes = [note({ id: 'a', research: true }), note({ id: 'b' })]
    expect(notesHubSummary(notes, [])).toEqual({
      subtitle: '2 notes · 1 waiting on research',
      badge: { label: '1 researching', tone: 'busy' },
    })
  })

  it('puts unseen findings and answers first', () => {
    const notes = [
      note({ id: 'a', research: true, findings: 'f', researchedAt: '2026-12-05T10:00:00Z' }),
      note({
        id: 'b',
        research: true,
        findings: 'f',
        researchedAt: '2026-12-01T10:00:00Z',
        researchSeenAt: '2026-12-02T10:00:00Z',
      }),
      note({ id: 'c', research: true }),
    ]
    const followUps: NoteFollowUp[] = [
      { id: 'q', noteId: 'b', question: 'Why?', answer: 'Because', answeredAt: '2026-12-04T10:00:00Z' },
    ]
    expect(notesHubSummary(notes, followUps)).toEqual({
      subtitle: '3 notes · 2 research ready',
      badge: { label: '2 new', tone: 'danger' },
    })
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
      subtitle: 'Import 27 maintenance jobs',
      badge: null,
    })
  })

  it('says all scheduled when nothing is due and every Job has a date', () => {
    const tasks = [
      job('a', { due: '2026-12-20' }),
      job('b', { due: '2027-04-01' }),
      job('c', { maintenanceArchived: true }),
    ]
    expect(houseHubSummary(tasks, today)).toEqual({ subtitle: '2 active jobs · All scheduled', badge: null })
  })

  it('counts what is due today and what needs a date, with a booked badge', () => {
    const tasks = [
      job('a', { due: today }),
      job('b', { due: today, dueTime: '09:00', bookingState: 'booked' }),
      job('c'),
      job('d'),
      job('e', { due: '2026-12-20' }),
    ]
    expect(houseHubSummary(tasks, today)).toEqual({
      subtitle: '2 due today · 2 need dates',
      badge: { label: '1 booked', tone: 'ok' },
    })
  })

  it('puts overdue first, and then names the booked Jobs in the line', () => {
    const tasks = [
      job('a', { due: '2026-12-01' }),
      job('b', { due: today }),
      job('c', { due: '2026-12-09', bookingState: 'booked' }),
      job('d'),
    ]
    expect(houseHubSummary(tasks, today)).toEqual({
      subtitle: '1 overdue · 1 due today · 1 needs date',
      badge: { label: '1 overdue', tone: 'danger' },
    })
    expect(houseHubSummary(tasks.slice(0, 3), today)).toEqual({
      subtitle: '1 overdue · 1 due today · 1 booked',
      badge: { label: '1 overdue', tone: 'danger' },
    })
  })

  it('leaves archived and completed occurrences out', () => {
    const tasks = [
      job('a', { due: '2026-11-01', maintenanceArchived: true }),
      job('b', { due: '2026-12-20' }),
      { ...job('b'), id: 'b-old', due: '2026-11-01', done: true, doneAt: '2026-11-01' },
    ]
    expect(houseHubSummary(tasks, today)).toEqual({ subtitle: '1 active job · All scheduled', badge: null })
  })
})

const order = (o: Partial<Order>): Order => ({ id: o.id ?? 'o', item: 'Desk lamp', status: 'ordered', ...o })

describe('ordersHubSummary', () => {
  it('describes the page before orders are saved on this device', () => {
    expect(ordersHubSummary(null, today)).toEqual({ subtitle: 'What’s on the way and when it arrives', dots: [] })
  })

  it('says nothing is on the way with no outstanding orders', () => {
    expect(ordersHubSummary([], today)).toEqual({ subtitle: 'Nothing on the way', dots: [] })
    expect(ordersHubSummary([order({ status: 'arrived' })], today)).toEqual({
      subtitle: 'Nothing on the way',
      dots: [],
    })
  })

  it('gives the summary line and one dot per status on the way, most urgent first', () => {
    const orders = [
      order({ id: 'a', status: 'ordered', eta: '2026-12-10' }),
      order({ id: 'b', status: 'shipped', eta: '2026-12-01' }),
      order({ id: 'c', status: 'out_for_delivery' }),
      order({ id: 'd', status: 'ordered' }),
      order({ id: 'e', status: 'arrived' }),
    ]
    expect(ordersHubSummary(orders, today)).toEqual({
      subtitle: '4 on the way · 1 arriving today · 1 late',
      dots: ['out_for_delivery', 'shipped', 'ordered'],
    })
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
      subtitle: 'What you own and owe · Amounts hidden here',
      badge: null,
    })
  })

  it('invites adding the first Account', () => {
    expect(netWorthHubSummary([], [], today)).toEqual({
      subtitle: 'Add what you own and owe · Amounts hidden here',
      badge: null,
    })
  })

  it('counts open Accounts and the ones that need updating, leaving Closed ones out of both', () => {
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
    const summary = netWorthHubSummary(accounts, balances, today)
    expect(summary).toEqual({
      subtitle: '3 accounts · Amounts hidden here',
      badge: { label: '1 stale', tone: 'neutral' },
    })
    expect(netWorthHubSummary(accounts.slice(0, 1), balances, today)).toEqual({
      subtitle: '1 account · Amounts hidden here',
      badge: null,
    })
  })

  it('marks nothing stale while this device has Accounts saved but no Balances yet', () => {
    const accounts = [account({ id: 'k', name: '401k' }), account({ id: 'c', name: 'Checking', kind: 'cash' })]
    expect(netWorthHubSummary(accounts, null, today)).toEqual({
      subtitle: '2 accounts · Amounts hidden here',
      badge: null,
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
  it('describes the page before anything is saved on this device', () => {
    expect(awsHubSummary(null, null, null)).toEqual({ subtitle: 'Instances, apps and costs', tone: 'muted' })
  })

  it('joins instances up, deploys and the month so far when all is well', () => {
    const instances = [
      inst({ id: 'a' }),
      inst({ id: 'b' }),
      inst({ id: 'c', state: 'stopped', systemStatus: null, instanceStatus: null }),
    ]
    const apps = [app('site', [deploy('SUCCEED'), deploy('FAILED')]), app('new', [])]
    expect(awsHubSummary(instances, apps, cost())).toEqual({
      subtitle: '2/3 EC2 up · Deploys OK · $24.80 MTD',
      tone: 'ok',
    })
  })

  it('leaves terminated instances out of the count', () => {
    const instances = [
      inst({ id: 'a' }),
      inst({ id: 'b', state: 'terminated', systemStatus: null, instanceStatus: null }),
    ]
    expect(awsHubSummary(instances, null, null)).toEqual({ subtitle: '1/1 EC2 up', tone: 'ok' })
    expect(awsHubSummary([], null, null)).toEqual({ subtitle: 'No EC2', tone: 'ok' })
  })

  it('is busy while a deploy runs or an instance is starting or stopping', () => {
    expect(awsHubSummary(null, [app('a', [deploy('RUNNING')]), app('b', [deploy('PENDING')])], null)).toEqual({
      subtitle: '2 deploying',
      tone: 'busy',
    })
    expect(awsHubSummary([inst({ state: 'stopping', systemStatus: null, instanceStatus: null })], null, null)).toEqual({
      subtitle: '0/1 EC2 up',
      tone: 'busy',
    })
  })

  it('flags a failed production deploy or a failing status check over anything busy', () => {
    const apps = [app('a', [deploy('FAILED')]), app('b', [deploy('RUNNING')])]
    expect(awsHubSummary(null, apps, null)).toEqual({ subtitle: '1 deploy failed', tone: 'danger' })
    expect(awsHubSummary([inst({ instanceStatus: 'impaired' })], [app('b', [deploy('RUNNING')])], null)).toEqual({
      subtitle: '1/1 EC2 up · 1 deploying',
      tone: 'danger',
    })
  })

  it('shows what is saved when only some of it is', () => {
    expect(awsHubSummary([inst({})], null, null)).toEqual({ subtitle: '1/1 EC2 up', tone: 'ok' })
    expect(awsHubSummary(null, null, cost())).toEqual({ subtitle: '$24.80 MTD', tone: 'ok' })
    expect(awsHubSummary(null, [], cost({ asOf: null, days: [] }))).toEqual({
      subtitle: 'Instances, apps and costs',
      tone: 'muted',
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
