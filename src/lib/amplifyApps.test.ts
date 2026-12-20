import { describe, expect, it } from 'vitest'
import {
  appSummary,
  appUrl,
  commitLine,
  commitTitle,
  deployInfo,
  deployTiming,
  duration,
  isDeploying,
  jobWhen,
  repoLink,
  sortApps,
  type AmplifyApp,
  type DeployJob,
} from './amplifyApps'

const now = new Date('2026-11-10T10:00:00-05:00')
const minutesAgo = (m: number) => new Date(now.getTime() - m * 60_000).toISOString()

const job = (over: Partial<DeployJob> = {}): DeployJob => ({
  id: '57',
  status: 'SUCCEED',
  commitId: 'abc',
  commitMessage: 'AWS page: Amplify apps',
  startedAt: minutesAgo(126),
  endedAt: minutesAgo(120),
  jobType: 'RELEASE',
  ...over,
})

const app = (over: Partial<AmplifyApp> = {}): AmplifyApp => ({
  id: 'app1',
  region: 'us-east-1',
  name: 'Site',
  repository: 'https://github.com/me/site',
  defaultDomain: 'app1.amplifyapp.com',
  productionBranch: 'main',
  jobs: [job()],
  branches: [],
  ...over,
})

describe('deployInfo', () => {
  it('labels each Amplify job status', () => {
    expect(deployInfo(job({ status: 'RUNNING' }))).toEqual({ label: 'Deploying', tone: 'busy' })
    expect(deployInfo(job({ status: 'PROVISIONING' })).label).toBe('Deploying')
    expect(deployInfo(job({ status: 'PENDING' })).label).toBe('Queued')
    expect(deployInfo(job({ status: 'SUCCEED' }))).toEqual({ label: 'Deployed', tone: 'ok' })
    expect(deployInfo(job({ status: 'FAILED' }))).toEqual({ label: 'Failed', tone: 'bad' })
    expect(deployInfo(job({ status: 'CANCELLED' }))).toEqual({ label: 'Cancelled', tone: 'idle' })
    expect(deployInfo(null)).toEqual({ label: 'No deploys', tone: 'idle' })
    expect(isDeploying(job({ status: 'RUNNING' }))).toBe(true)
    expect(isDeploying(job())).toBe(false)
  })
})

describe('deployTiming', () => {
  it('says when it started while running, and when it finished and how long it took after', () => {
    expect(deployTiming(job({ status: 'RUNNING', startedAt: minutesAgo(4), endedAt: null }), now)).toBe(
      'Started 4 min ago',
    )
    expect(deployTiming(job({ status: 'PENDING', startedAt: minutesAgo(0), endedAt: null }), now)).toBe(
      'Queued just now',
    )
    expect(deployTiming(job(), now)).toBe('Deployed 2 hr ago · took 6 min')
    expect(deployTiming(job({ status: 'FAILED', endedAt: minutesAgo(20) }), now)).toBe('Failed 20 min ago')
    expect(deployTiming(null, now)).toBeNull()
  })

  it('formats durations', () => {
    expect(duration(job({ startedAt: minutesAgo(1), endedAt: minutesAgo(1) }))).toBe('under a minute')
    expect(duration(job({ startedAt: minutesAgo(65), endedAt: minutesAgo(0) }))).toBe('1 hr 5 min')
    expect(duration(job({ endedAt: null }))).toBeNull()
  })
})

describe('commit lines', () => {
  it("shortens GitHub's merge commits and names manual deploys", () => {
    expect(commitTitle(job({ commitMessage: 'Merge pull request #22 from BrandonTRamos/t3/ec2-controls' }))).toBe(
      'PR #22 · t3/ec2-controls',
    )
    expect(commitTitle(job({ commitMessage: null, jobType: 'MANUAL' }))).toBe('Manual deploy')
    expect(commitLine(app())).toBe('main · AWS page: Amplify apps')
    expect(commitLine(app({ jobs: [] }))).toBe('main')
  })

  it('dates deploys in the details sheet', () => {
    expect(jobWhen(job({ startedAt: '2026-11-10T09:14:00-05:00', endedAt: '2026-11-10T09:20:00-05:00' }), now)).toBe(
      'Today 9:14 AM · 6 min',
    )
    expect(jobWhen(job({ status: 'RUNNING', startedAt: '2026-11-09T18:02:00-05:00', endedAt: null }), now)).toBe(
      'Yesterday 6:02 PM · Deploying',
    )
  })
})

describe('sortApps and appSummary', () => {
  it('puts deploying apps first, then the most recently deployed', () => {
    const old = app({ id: 'a', name: 'Old', jobs: [job({ startedAt: minutesAgo(900) })] })
    const recent = app({ id: 'b', name: 'Recent', jobs: [job({ startedAt: minutesAgo(30) })] })
    const busy = app({
      id: 'c',
      name: 'Busy',
      jobs: [job({ status: 'RUNNING', startedAt: minutesAgo(2000), endedAt: null })],
    })
    const none = app({ id: 'd', name: 'None', jobs: [] })
    expect(sortApps([old, none, recent, busy]).map((a) => a.name)).toEqual(['Busy', 'Recent', 'Old', 'None'])
    expect(appSummary([old, recent, busy])).toBe('1 deploying · 2 deployed')
    expect(appSummary([])).toBe('No apps')
  })
})

describe('links', () => {
  it("builds the production branch's address and the repository's short name", () => {
    expect(appUrl(app())).toBe('https://main.app1.amplifyapp.com')
    expect(appUrl(app({ productionBranch: 'feature/x' }))).toBe('https://feature-x.app1.amplifyapp.com')
    expect(appUrl(app({ defaultDomain: null }))).toBeNull()
    expect(repoLink(app())).toEqual({ href: 'https://github.com/me/site', label: 'me/site' })
    expect(repoLink(app({ repository: 'javascript:alert(1)' }))).toBeNull()
    expect(repoLink(app({ repository: null }))).toBeNull()
  })
})
