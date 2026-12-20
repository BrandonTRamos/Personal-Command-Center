import { describe, expect, it } from 'vitest'
import { diffRecords } from './ec2'
import {
  fromStoredApp,
  productionBranchOf,
  sameApp,
  toAppRecord,
  toDeployJob,
  toStoredApp,
  type ApiJob,
} from './amplify'

const job = (id: string, over: Partial<ApiJob> = {}): ApiJob => ({
  jobId: id,
  status: 'SUCCEED',
  commitId: 'abc123',
  commitMessage: `Commit ${id}\n\nLonger body`,
  startTime: new Date('2026-11-10T15:00:00Z'),
  endTime: new Date('2026-11-10T15:06:00Z'),
  jobType: 'RELEASE',
  ...over,
})

describe('toDeployJob', () => {
  it('keeps the first line of the commit and ISO times', () => {
    expect(toDeployJob(job('57'))).toEqual({
      id: '57',
      status: 'SUCCEED',
      commitId: 'abc123',
      commitMessage: 'Commit 57',
      startedAt: '2026-11-10T15:00:00.000Z',
      endedAt: '2026-11-10T15:06:00.000Z',
      jobType: 'RELEASE',
    })
  })

  it("drops a manual deploy's placeholder commit and a running job's missing end", () => {
    const manual = toDeployJob(
      job('3', { jobType: 'MANUAL', commitId: 'HEAD', commitMessage: 'HEAD', endTime: undefined, status: 'RUNNING' }),
    )
    expect(manual).toMatchObject({ commitId: null, commitMessage: null, endedAt: null, status: 'RUNNING' })
    expect(toDeployJob({})).toBeNull()
  })
})

describe('productionBranchOf', () => {
  const branches = [
    { branchName: 'dev', stage: 'DEVELOPMENT' },
    { branchName: 'main' },
    { branchName: 'live', stage: 'PRODUCTION' },
  ]
  it("prefers Amplify's production branch, then the PRODUCTION stage, then main", () => {
    expect(productionBranchOf({ productionBranch: { branchName: 'dev' } }, branches)).toBe('dev')
    expect(productionBranchOf({}, branches)).toBe('live')
    expect(productionBranchOf({}, branches.slice(0, 2))).toBe('main')
    expect(productionBranchOf({}, [{ branchName: 'trunk' }])).toBe('trunk')
    expect(productionBranchOf({}, [{ branchName: 'a' }, { branchName: 'b' }])).toBeNull()
  })
})

describe('toAppRecord', () => {
  it('keeps the newest 5 production deploys and lists the other branches with their latest', () => {
    const rec = toAppRecord(
      'us-east-1',
      { appId: 'app1', name: 'Site', repository: 'https://github.com/me/site', defaultDomain: 'app1.amplifyapp.com' },
      [{ branchName: 'main', stage: 'PRODUCTION' }, { branchName: 'preview' }],
      ['1', '7', '3', '6', '5', '4', '2'].map((id) => job(id)),
      new Map([['preview', job('9', { status: 'FAILED' })]]),
    )!
    expect(rec.productionBranch).toBe('main')
    expect(rec.jobs.map((j) => j.id)).toEqual(['7', '6', '5', '4', '3'])
    expect(rec.branches).toEqual([
      { name: 'preview', stage: null, latest: expect.objectContaining({ id: '9', status: 'FAILED' }) },
    ])
  })
})

describe('stored apps', () => {
  const rec = toAppRecord(
    'us-east-1',
    { appId: 'app1', name: 'Site' },
    [{ branchName: 'main' }],
    [job('2'), job('1')],
    new Map(),
  )!

  it('round-trips through the stored row, and survives bad JSON', () => {
    const row = { ...toStoredApp(rec), createdAt: 'x', updatedAt: 'y' }
    expect(fromStoredApp(row)).toEqual(rec)
    expect(sameApp(fromStoredApp(row), rec)).toBe(true)
    expect(fromStoredApp({ id: 'app1', jobs: '{oops', branches: null })).toMatchObject({
      jobs: [],
      branches: [],
      name: 'app1',
    })
  })

  it("updates only apps whose deploys changed, and keeps an unreachable region's apps", () => {
    const changed = { ...rec, jobs: [{ ...rec.jobs[0], status: 'RUNNING' }] }
    const other = { ...rec, id: 'app2', region: 'eu-west-1' }
    expect(diffRecords([rec, other], [rec], ['us-east-1'], sameApp)).toEqual({ create: [], update: [], remove: [] })
    expect(diffRecords([rec], [changed], ['us-east-1'], sameApp).update).toEqual([changed])
    expect(diffRecords([rec, other], [], ['us-east-1', 'eu-west-1'], sameApp).remove).toEqual(['app1', 'app2'])
  })
})
