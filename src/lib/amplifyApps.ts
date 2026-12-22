import {
  fromStoredApp,
  type AppRecord,
  type BranchInfo,
  type DeployJob,
} from '../../amplify/functions/aws-monitor/amplify'
import { dayDiff, monthDay, weekdayShort } from './dates'
import { ago } from './events'
import { clockLabel } from './timeline'
import type { Tone } from './aws'

export type { AppRecord as AmplifyApp, BranchInfo, DeployJob }
export const toAmplifyApp = fromStoredApp

/** A deploy that hasn't finished. */
export type RunningKind = 'deploying' | 'queued' | 'cancelling'
type Kind = RunningKind | 'deployed' | 'failed' | 'cancelled'
const KINDS: Record<Kind, { label: string; tone: Tone }> = {
  deploying: { label: 'Deploying', tone: 'busy' },
  queued: { label: 'Queued', tone: 'busy' },
  cancelling: { label: 'Cancelling', tone: 'busy' },
  deployed: { label: 'Deployed', tone: 'ok' },
  failed: { label: 'Failed', tone: 'bad' },
  cancelled: { label: 'Cancelled', tone: 'idle' },
}
const STATUS_KIND: Record<string, Kind> = {
  PROVISIONING: 'deploying',
  RUNNING: 'deploying',
  SUCCEED: 'deployed',
  FAILED: 'failed',
  CANCELLING: 'cancelling',
  CANCELLED: 'cancelled',
}
const kindOf = (status: string): Kind => STATUS_KIND[status] ?? 'queued'

export const deployInfo = (job: Pick<DeployJob, 'status'> | null | undefined): { label: string; tone: Tone } =>
  job ? KINDS[kindOf(job.status)] : { label: 'No deploys', tone: 'idle' }
export function runningKind(job: Pick<DeployJob, 'status'> | null | undefined): RunningKind | null {
  const kind = job && kindOf(job.status)
  return kind === 'deploying' || kind === 'queued' || kind === 'cancelling' ? kind : null
}
export const isDeploying = (job: Pick<DeployJob, 'status'> | null | undefined) => runningKind(job) !== null
export const latestJob = (app: AppRecord): DeployJob | null => app.jobs[0] ?? null

export function duration(job: Pick<DeployJob, 'startedAt' | 'endedAt'>): string | null {
  if (!job.startedAt || !job.endedAt) return null
  const minutes = Math.round((Date.parse(job.endedAt) - Date.parse(job.startedAt)) / 60_000)
  if (!Number.isFinite(minutes) || minutes < 0) return null
  if (minutes < 1) return 'under a minute'
  if (minutes < 60) return `${minutes} min`
  const rest = minutes % 60
  return `${Math.floor(minutes / 60)} hr${rest ? ` ${rest} min` : ''}`
}

export function deployTiming(job: DeployJob | null, now: Date): string | null {
  if (!job) return null
  const kind = kindOf(job.status)
  const at = isDeploying(job) ? job.startedAt : (job.endedAt ?? job.startedAt)
  if (!at) return null
  const when = ago(new Date(at), now)
  if (kind === 'deploying' || kind === 'cancelling') return `Started ${when}`
  if (kind === 'queued') return `Queued ${when}`
  if (kind === 'failed') return `Failed ${when}`
  if (kind === 'cancelled') return `Cancelled ${when}`
  const took = duration(job)
  return `Deployed ${when}${took ? ` · took ${took}` : ''}`
}

export const buildLabel = (job: Pick<DeployJob, 'id'>) => `Build #${job.id}`

export function commitTitle(job: Pick<DeployJob, 'commitMessage' | 'jobType'>): string | null {
  const msg = job.commitMessage
  if (!msg) return job.jobType === 'MANUAL' ? 'Manual deploy' : null
  const merge = /^Merge pull request #(\d+) from [^/\s]+\/(\S+)/.exec(msg)
  return merge ? `PR #${merge[1]} · ${merge[2]}` : msg
}

export function commitLine(app: AppRecord): string | null {
  const job = latestJob(app)
  return [app.productionBranch, job ? commitTitle(job) : null].filter(Boolean).join(' · ') || null
}

export function whenLabel(iso: string | null, now: Date): string | null {
  if (!iso) return null
  const at = new Date(iso)
  if (Number.isNaN(at.getTime())) return null
  const days = dayDiff(at, now)
  const day = days === 0 ? 'Today' : days === 1 ? 'Yesterday' : `${weekdayShort(at)}, ${monthDay(at)}`
  return `${day} ${clockLabel(at.getHours() * 60 + at.getMinutes())}`
}

export function jobWhen(job: DeployJob, now: Date): string {
  const when = whenLabel(job.startedAt, now)
  const tail = isDeploying(job) ? deployInfo(job).label : duration(job)
  return [when, tail].filter(Boolean).join(' · ') || deployInfo(job).label
}

export function sortApps<T extends AppRecord>(list: T[]): T[] {
  const busy = (a: T) => (isDeploying(latestJob(a)) ? 0 : 1)
  const last = (a: T) => latestJob(a)?.startedAt ?? ''
  return [...list].sort((a, b) => busy(a) - busy(b) || last(b).localeCompare(last(a)) || a.name.localeCompare(b.name))
}

export function appSummary(list: AppRecord[]): string {
  if (!list.length) return 'No apps'
  const counts = new Map<string, number>()
  for (const app of sortApps(list)) {
    const label = deployInfo(latestJob(app)).label.toLowerCase()
    counts.set(label, (counts.get(label) ?? 0) + 1)
  }
  return [...counts].map(([label, n]) => `${n} ${label}`).join(' · ')
}

export const appUrl = (app: Pick<AppRecord, 'defaultDomain' | 'productionBranch'>): string | null =>
  app.defaultDomain && app.productionBranch
    ? `https://${app.productionBranch.replace(/[^A-Za-z0-9-]/g, '-')}.${app.defaultDomain}`
    : null

export function repoLink(app: Pick<AppRecord, 'repository'>): { href: string; label: string } | null {
  const url = app.repository
  if (!url || !/^https:\/\//i.test(url)) return null
  try {
    const { host, pathname } = new URL(url)
    return { href: url, label: pathname.replace(/^\/+|\/+$/g, '').replace(/\.git$/, '') || host }
  } catch {
    return null
  }
}

export const appConsoleUrl = (app: Pick<AppRecord, 'id' | 'region'>) =>
  `https://${app.region}.console.aws.amazon.com/amplify/apps/${app.id}/overview`
