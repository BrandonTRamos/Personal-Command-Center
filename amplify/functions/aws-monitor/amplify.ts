// Amplify apps as the AWS page shows them, with no AWS imports so it can be tested (and shared with the app).

/** One deploy (an Amplify job) on a branch. */
export type DeployJob = {
  /** The job number ("57"). */
  id: string
  /** PENDING, PROVISIONING, RUNNING, SUCCEED, FAILED, CANCELLING or CANCELLED (CREATED for a manual deploy waiting on files). */
  status: string
  commitId: string | null
  /** The first line of the commit message (null for a manual deploy). */
  commitMessage: string | null
  /** ISO datetimes. */
  startedAt: string | null
  endedAt: string | null
  /** RELEASE (a push), RETRY, MANUAL or WEB_HOOK. */
  jobType: string | null
}

/** A branch other than the production one, with its latest deploy. */
export type BranchInfo = {
  name: string
  /** PRODUCTION, BETA, DEVELOPMENT, EXPERIMENTAL or PULL_REQUEST. */
  stage: string | null
  latest: DeployJob | null
}

/** One app as stored in the AmplifyApp model (id = the app id; `jobs` and `branches` are stored as JSON). */
export type AppRecord = {
  id: string
  region: string
  name: string
  /** The connected repository's URL, if any. */
  repository: string | null
  /** e.g. "d2bie18ezxg8tg.amplifyapp.com"; each branch is served at <branch>.<defaultDomain>. */
  defaultDomain: string | null
  /** The branch the card follows (see productionBranchOf). */
  productionBranch: string | null
  /** The production branch's latest deploys, newest first (up to RECENT_JOBS). */
  jobs: DeployJob[]
  branches: BranchInfo[]
}

/** How many of the production branch's deploys are kept (the details sheet's "Recent deploys"). */
export const RECENT_JOBS = 5

// ---------- From the Amplify API ----------

/** The parts of the Amplify API's App this uses (ListApps, GetApp). */
export type ApiApp = {
  appId?: string
  name?: string
  repository?: string
  defaultDomain?: string
  productionBranch?: { branchName?: string }
}

/** The parts of the Amplify API's Branch this uses (ListBranches). */
export type ApiBranch = { branchName?: string; stage?: string }

/** The parts of the Amplify API's JobSummary this uses (ListJobs). */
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

/** A manual deploy's commit fields hold placeholders like "HEAD" or "Manually deployed"; those aren't commits. */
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
    commitMessage: manual ? null : realCommit(job.commitMessage)?.slice(0, 200) ?? null,
    startedAt: iso(job.startTime),
    endedAt: iso(job.endTime),
    jobType: job.jobType ?? null,
  }
}

/**
 * The branch an app's card follows: the one Amplify calls production, else the branch staged PRODUCTION, else
 * `main`, else the only branch. Null when there's no telling (several branches, none of them obvious).
 */
export function productionBranchOf(app: ApiApp, branches: ApiBranch[]): string | null {
  const names = branches.map((b) => b.branchName).filter((n): n is string => !!n)
  const named = app.productionBranch?.branchName
  if (named && names.includes(named)) return named
  const staged = branches.find((b) => b.stage === 'PRODUCTION' && b.branchName)?.branchName
  if (staged) return staged
  if (names.includes('main')) return 'main'
  if (names.length === 1) return names[0]
  return named ?? null
}

/** An app's record from its ListApps entry, its branches, the production branch's jobs and each other branch's latest. */
export function toAppRecord(
  region: string,
  app: ApiApp,
  branches: ApiBranch[],
  productionJobs: ApiJob[],
  latestByBranch: Map<string, ApiJob | undefined>,
): AppRecord | null {
  if (!app.appId) return null
  const production = productionBranchOf(app, branches)
  const others = branches
    .filter((b) => b.branchName && b.branchName !== production)
    .map((b) => {
      const latest = latestByBranch.get(b.branchName!)
      return { name: b.branchName!, stage: b.stage ?? null, latest: latest ? toDeployJob(latest) : null }
    })
    .sort((a, b) => a.name.localeCompare(b.name))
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
    branches: others,
  }
}

// ---------- Stored rows ----------

/** The row as the data API takes it: jobs and branches as JSON strings. */
export type StoredApp = Omit<AppRecord, 'jobs' | 'branches'> & { jobs: string; branches: string }

export const toStoredApp = (rec: AppRecord): StoredApp => ({ ...rec, jobs: JSON.stringify(rec.jobs), branches: JSON.stringify(rec.branches) })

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

/** A stored row (which has extra fields such as updatedAt, and may leave unset ones out) as an AppRecord. */
export function fromStoredApp(row: StoredAppRow): AppRecord {
  return {
    id: row.id,
    region: row.region ?? '',
    name: row.name ?? row.id,
    repository: row.repository ?? null,
    defaultDomain: row.defaultDomain ?? null,
    productionBranch: row.productionBranch ?? null,
    jobs: parseList<DeployJob>(row.jobs),
    branches: parseList<BranchInfo>(row.branches),
  }
}

export const sameApp = (a: AppRecord, b: AppRecord) => JSON.stringify(toStoredApp(a)) === JSON.stringify(toStoredApp(b))

// ---------- Deploy events ----------

export const DEPLOY_CHANGE = 'Amplify Deployment Status Change'
