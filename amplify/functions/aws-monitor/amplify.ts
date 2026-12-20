export type DeployJob = {
  id: string
  status: string
  commitId: string | null
  commitMessage: string | null
  startedAt: string | null
  endedAt: string | null
  jobType: string | null
}
export type BranchInfo = { name: string; stage: string | null; latest: DeployJob | null }
export type AppRecord = {
  id: string
  region: string
  name: string
  repository: string | null
  defaultDomain: string | null
  productionBranch: string | null
  jobs: DeployJob[]
  branches: BranchInfo[]
}
export const RECENT_JOBS = 5

export type ApiApp = {
  appId?: string
  name?: string
  repository?: string
  defaultDomain?: string
  productionBranch?: { branchName?: string }
}
export type ApiBranch = { branchName?: string; stage?: string }
export type ApiJob = {
  jobId?: string
  status?: string
  commitId?: string
  commitMessage?: string
  startTime?: Date | string
  endTime?: Date | string
  jobType?: string
}

const iso = (d: Date | string | undefined) => {
  if (!d) return null
  const date = new Date(d)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

const realCommit = (s: string | undefined) => {
  const line = s?.split('\n')[0].trim()
  return line && line !== 'HEAD' ? line : null
}

export function toDeployJob(job: ApiJob): DeployJob | null {
  if (!job.jobId) return null
  const manual = job.jobType === 'MANUAL'
  return {
    id: job.jobId,
    status: job.status ?? 'PENDING',
    commitId: manual ? null : realCommit(job.commitId),
    commitMessage: manual ? null : (realCommit(job.commitMessage)?.slice(0, 200) ?? null),
    startedAt: iso(job.startTime),
    endedAt: iso(job.endTime),
    jobType: job.jobType ?? null,
  }
}

export function productionBranchOf(app: ApiApp, branches: ApiBranch[]): string | null {
  const names = branches.map((b) => b.branchName).filter((n): n is string => !!n)
  const named = app.productionBranch?.branchName
  if (named && names.includes(named)) return named
  const staged = branches.find((b) => b.stage === 'PRODUCTION' && b.branchName)?.branchName
  if (staged) return staged
  if (names.includes('main')) return 'main'
  return names.length === 1 ? names[0] : (named ?? null)
}

export function toAppRecord(
  region: string,
  app: ApiApp,
  branches: ApiBranch[],
  productionJobs: ApiJob[],
  latestByBranch: Map<string, ApiJob | undefined>,
): AppRecord | null {
  if (!app.appId) return null
  const production = productionBranchOf(app, branches)
  return {
    id: app.appId,
    region,
    name: app.name ?? app.appId,
    repository: app.repository?.trim() || null,
    defaultDomain: app.defaultDomain ?? null,
    productionBranch: production,
    jobs: productionJobs
      .map(toDeployJob)
      .filter((j): j is DeployJob => j !== null)
      .sort((a, b) => Number(b.id) - Number(a.id) || (b.startedAt ?? '').localeCompare(a.startedAt ?? ''))
      .slice(0, RECENT_JOBS),
    branches: branches
      .filter((b) => b.branchName && b.branchName !== production)
      .map((b) => {
        const latest = latestByBranch.get(b.branchName!)
        return { name: b.branchName!, stage: b.stage ?? null, latest: latest ? toDeployJob(latest) : null }
      })
      .sort((a, b) => a.name.localeCompare(b.name)),
  }
}

export type StoredApp = Omit<AppRecord, 'jobs' | 'branches'> & { jobs: string; branches: string }
export const toStoredApp = (rec: AppRecord): StoredApp => ({
  ...rec,
  jobs: JSON.stringify(rec.jobs),
  branches: JSON.stringify(rec.branches),
})
type StoredAppRow = { id: string } & { [K in keyof StoredApp]?: StoredApp[K] | null }

const parseList = <T>(json: string | null | undefined): T[] => {
  if (!json) return []
  try {
    const value = JSON.parse(json) as unknown
    return Array.isArray(value) ? (value as T[]) : []
  } catch {
    return []
  }
}

export const fromStoredApp = (row: StoredAppRow): AppRecord => ({
  id: row.id,
  region: row.region ?? '',
  name: row.name ?? row.id,
  repository: row.repository ?? null,
  defaultDomain: row.defaultDomain ?? null,
  productionBranch: row.productionBranch ?? null,
  jobs: parseList<DeployJob>(row.jobs),
  branches: parseList<BranchInfo>(row.branches),
})

export const sameApp = (a: AppRecord, b: AppRecord) => JSON.stringify(toStoredApp(a)) === JSON.stringify(toStoredApp(b))
export const DEPLOY_CHANGE = 'Amplify Deployment Status Change'
