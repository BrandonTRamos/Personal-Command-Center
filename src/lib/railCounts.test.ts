import { describe, expect, it } from 'vitest'
import type { Briefing, Note, Order, Task } from '../data/types'
import type { AmplifyApp, DeployJob } from './amplifyApps'
import type { Instance } from './aws'
import { dayProgress } from './dayView'
import { railCounts, type RailInput } from './railCounts'
import { taskList } from './tasks'

const now = new Date('2026-12-21T09:41:00-05:00')
const nothing: RailInput = { tasks: [], briefings: [], research: [], orders: null, instances: null, apps: null }
const counts = (over: Partial<RailInput>) => railCounts({ ...nothing, ...over }, now)

const task = (id: string, over: Partial<Task>): Task => ({ id, title: id, due: null, done: false, ...over })
const order = (id: string, over: Partial<Order>): Order => ({ id, item: id, status: 'shipped', ...over })
const app = (id: string, status: string) =>
  ({ id, name: id, jobs: [{ id: '1', status } as DeployJob] }) as unknown as AmplifyApp
const instance = (id: string, systemStatus: string) =>
  ({ id, region: 'us-east-1', state: 'running', systemStatus, instanceStatus: 'ok' }) as unknown as Instance

describe('railCounts', () => {
  it('shows nothing when nothing is waiting', () => {
    expect(counts({})).toEqual({})
    expect(
      counts({
        tasks: [task('later', { due: '2026-12-22' })],
        briefings: [{ id: 'b', readAt: '2026-12-21T12:00:00Z' } as Briefing],
        orders: [order('coming', { eta: '2026-12-23' })],
        instances: [instance('web', 'ok')],
        apps: [app('site', 'SUCCEED')],
      }),
    ).toEqual({})
  })

  it('counts late tasks in red, the same number as Today and Tasks', () => {
    const tasks = [
      task('two days late', { due: '2026-12-19' }),
      task('past its time', { due: '2026-12-21', dueTime: '08:00' }),
      task('later today', { due: '2026-12-21', dueTime: '18:00' }),
      task('waiting', { due: '2026-12-01', waitingOn: 'Sam', waitingSince: '2026-12-01' }),
      task('done', { due: '2026-12-01', done: true }),
    ]
    expect(counts({ tasks }).tasks).toEqual({ text: '2', spoken: '2 late', tone: 'danger' })
    expect(taskList(tasks, now, 'upcoming', () => true).late).toBe(2)
    expect(dayProgress(tasks, now, now).overdue).toBe(2)
  })

  it('counts unread briefings and notes with new research in the accent colour', () => {
    const briefings = [{ id: 'a' }, { id: 'b' }, { id: 'c', readAt: '2026-12-21T12:00:00Z' }] as Briefing[]
    const note: Note = { id: 'n', text: 'x' }
    expect(counts({ briefings, research: [{ note, kind: 'answer', at: '2026-12-21T12:00:00Z' }] })).toEqual({
      briefings: { text: '2', spoken: '2 unread', tone: 'accent' },
      notes: { text: '1', spoken: '1 with new research or answers', tone: 'accent' },
    })
  })

  it('counts the Late group on Orders, Delayed included, and says late', () => {
    const orders = [
      order('missed', { eta: '2026-12-20' }),
      order('delayed', { status: 'delayed', eta: '2026-12-30' }),
      order('today', { eta: '2026-12-21' }),
      order('arrived', { status: 'arrived', eta: '2026-12-01' }),
    ]
    expect(counts({ orders }).orders).toEqual({ text: '2 late', spoken: '2 late', tone: 'danger' })
  })

  it('says what is wrong on AWS: failed deploys, unhealthy instances, or both together', () => {
    const apps = [app('site', 'FAILED'), app('other', 'SUCCEED')]
    const instances = [instance('web', 'impaired')]
    expect(counts({ apps }).aws).toEqual({ text: '1 failed', spoken: '1 failed', tone: 'danger' })
    expect(counts({ instances }).aws?.text).toBe('1 unhealthy')
    expect(counts({ apps, instances }).aws?.text).toBe('2 problems')
  })
})
