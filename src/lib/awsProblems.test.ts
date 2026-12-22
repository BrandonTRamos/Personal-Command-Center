import { describe, expect, it } from 'vitest'
import type { AmplifyApp, DeployJob } from './amplifyApps'
import type { Instance } from './aws'
import { awsProblems, problemActions, problemText } from './awsProblems'
import { awsHubSummary } from './moreHub'

const now = new Date('2026-12-21T10:00:00-05:00')
const minutesAgo = (m: number) => new Date(now.getTime() - m * 60_000).toISOString()

const job = (status: string, over: Partial<DeployJob> = {}): DeployJob => ({
  id: '12',
  status,
  commitId: 'abc',
  commitMessage: 'Add reminders',
  startedAt: minutesAgo(24),
  endedAt: minutesAgo(20),
  jobType: 'RELEASE',
  ...over,
})
const app = (name: string, jobs: DeployJob[], over: Partial<AmplifyApp> = {}): AmplifyApp => ({
  id: name,
  region: 'us-east-1',
  name,
  repository: null,
  defaultDomain: `${name}.amplifyapp.com`,
  productionBranch: 'main',
  jobs,
  branches: [],
  ...over,
})
const instance = (name: string, over: Partial<Instance> = {}): Instance => ({
  id: `i-${name}`,
  region: 'us-east-1',
  name,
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
const running = job('RUNNING', { id: '13', startedAt: minutesAgo(4), endedAt: null })
const names = (instances: Instance[] | null, apps: AmplifyApp[] | null) =>
  awsProblems(instances, apps).map((p) => (p.kind === 'deploy' ? p.app.name : p.instance.name))

describe('awsProblems', () => {
  it('lists nothing before data loads or when all is well', () => {
    expect(awsProblems(null, null)).toEqual([])
    expect(awsProblems([instance('web')], [app('site', [job('SUCCEED'), job('FAILED')]), app('new', [])])).toEqual([])
  })

  it('lists a production deploy that failed', () => {
    const site = app('site', [job('FAILED'), job('SUCCEED')])
    expect(awsProblems([], [site])).toEqual([{ kind: 'deploy', app: site, job: site.jobs[0], next: null }])
  })

  it('leaves out other branches', () => {
    const branches = [{ name: 'dev', stage: 'DEVELOPMENT', latest: job('FAILED') }]
    expect(names([], [app('site', [job('SUCCEED')], { branches })])).toEqual([])
  })

  it('keeps a failure listed while the next deploy runs, and drops it once one succeeds', () => {
    const failed = job('FAILED')
    expect(awsProblems([], [app('site', [running, failed])])[0]).toMatchObject({ job: failed, next: running })
    expect(names([], [app('site', [job('SUCCEED', { id: '13' }), failed])])).toEqual([])
    expect(names([], [app('site', [running, job('SUCCEED'), failed])])).toEqual([])
  })

  it('keeps a failure listed after a cancelled deploy, which fixed nothing', () => {
    expect(awsProblems([], [app('site', [job('CANCELLED', { id: '13' }), job('FAILED')])])[0]).toMatchObject({
      next: null,
    })
  })

  it('lists running instances failing a check, never stopped or starting ones', () => {
    const impaired = { systemStatus: 'impaired' }
    expect(
      names(
        [
          instance('web', impaired),
          instance('old', { ...impaired, state: 'stopped' }),
          instance('new', { instanceStatus: 'initializing' }),
        ],
        [],
      ),
    ).toEqual(['web'])
  })

  it('lists several: deploys with the newest failure first, then instances by name', () => {
    const bad = { instanceStatus: 'impaired' }
    const apps = [
      app('older', [job('FAILED', { endedAt: minutesAgo(90) })]),
      app('newer', [job('FAILED', { endedAt: minutesAgo(5) })]),
    ]
    expect(names([instance('web', bad), instance('db', bad)], apps)).toEqual(['newer', 'older', 'db', 'web'])
  })
})

describe('problemText', () => {
  const text = (list: [Instance[], AmplifyApp[]], checkedAt: Date | null = now) =>
    problemText(awsProblems(...list)[0], now, checkedAt)

  it('names the app, when its deploy failed and the commit', () => {
    expect(text([[], [app('site', [job('FAILED')])]])).toEqual({
      title: 'site deploy failed',
      detail: '20 min ago · Add reminders',
      next: null,
    })
  })

  it('falls back to the build number, and to the start or no time', () => {
    const bare = { commitMessage: null, endedAt: null }
    expect(text([[], [app('site', [job('FAILED', bare)])]]).detail).toBe('24 min ago · Build #12')
    expect(text([[], [app('site', [job('FAILED', { ...bare, startedAt: null })])]]).detail).toBe(
      'Time unknown · Build #12',
    )
  })

  it('says when a new deploy is under way after a failure', () => {
    const next = (over: DeployJob) => text([[], [app('site', [over, job('FAILED')])]]).next
    expect(next(running)).toBe('New deploy running, started 4 min ago')
    expect(next({ ...running, status: 'PENDING' })).toBe('New deploy queued 4 min ago')
    expect(next({ ...running, status: 'PENDING', startedAt: null })).toBe('New deploy queued')
    expect(next({ ...running, status: 'CANCELLING' })).toBe('New deploy being cancelled, started 4 min ago')
  })

  it('says when an unhealthy instance was checked, or last updated if this visit hasn’t checked it', () => {
    const bad = { systemStatus: 'impaired', updatedAt: minutesAgo(180) }
    expect(text([[instance('web', bad)], []])).toEqual({
      title: 'web is unhealthy',
      detail: '1 of 2 checks failed · Checked just now',
      next: null,
    })
    expect(text([[instance('web', { ...bad, name: null })], []], null)).toMatchObject({
      title: 'i-web is unhealthy',
      detail: '1 of 2 checks failed · Last updated 3 hr ago',
    })
    expect(text([[instance('web', { ...bad, updatedAt: undefined })], []], null).detail).toBe(
      '1 of 2 checks failed · Time unknown',
    )
  })
})

describe('problemActions', () => {
  it('opens the app’s details, and the app itself when it has an address', () => {
    const site = app('site', [job('FAILED')], { id: 'd1' })
    expect(problemActions(awsProblems([], [site])[0])).toEqual({
      name: 'site',
      see: 'See deploy',
      target: { kind: 'deploy', id: 'd1' },
      url: 'https://main.site.amplifyapp.com',
    })
    expect(problemActions(awsProblems([], [{ ...site, productionBranch: null }])[0]).url).toBeNull()
  })

  it('opens the instance’s details, by its ID when it has no name', () => {
    const web = instance('web', { systemStatus: 'impaired' })
    const target = { kind: 'instance', id: 'i-web' }
    expect(problemActions(awsProblems([web], [])[0])).toEqual({ name: 'web', see: 'See instance', target, url: null })
    expect(problemActions(awsProblems([{ ...web, name: null }], [])[0]).name).toBe('i-web')
  })
})

describe('the AWS summary on More', () => {
  it('signals trouble exactly when there is a problem', () => {
    const cases: [Instance[], AmplifyApp[]][] = [
      [[instance('web')], [app('site', [job('SUCCEED')])]],
      [[instance('web')], [app('site', [running, job('SUCCEED')])]],
      [[instance('web')], [app('site', [running, job('FAILED')])]],
      [[instance('web')], [app('site', [job('CANCELLED'), job('FAILED')])]],
      [[instance('web', { systemStatus: 'impaired' })], []],
      [[instance('web', { systemStatus: 'impaired', state: 'stopped' })], []],
    ]
    expect(cases.map(([i, a]) => [awsProblems(i, a).length, awsHubSummary(i, a, null).status?.words])).toEqual([
      [0, undefined],
      [0, undefined],
      [1, '1 failed'],
      [1, '1 failed'],
      [1, '1 unhealthy'],
      [0, undefined],
    ])
  })

  it('still says a deploy failed while the next one runs', () => {
    expect(awsHubSummary(null, [app('site', [running, job('FAILED')])], null)).toEqual({
      description: '1 deploying',
      status: { words: '1 failed', tone: 'late' },
    })
  })
})
