// What the AWS page's Apps section shows for Amplify apps: deploy states, timings and links. Pure, so it's tested.
import { fromStoredApp, type AppRecord, type BranchInfo, type DeployJob } from '../../amplify/functions/aws-monitor/amplify'
import { dayDiff, monthDay, weekdayShort } from './dates'
import { ago } from './events'
import { clockLabel } from './timeline'
import type { Tone } from './aws'

export type { AppRecord as AmplifyApp, BranchInfo, DeployJob }

/** An AmplifyApp row (or a saved copy of one) as the app uses it. */
export const toAmplifyApp = fromStoredApp

type Kind = 'deploying' | 'queued' | 'cancelling' | 'deployed' | 'failed' | 'cancelled'

const KINDS: Record<Kind, { label: string; tone: Tone }> = {
  deploying: { label: 'Deploying', tone: 'busy' },
  queued: { label: 'Queued', tone: 'busy' },
  cancelling: { label: 'Cancelling', tone: 'busy' },
  deployed: { label: 'Deployed', tone: 'ok' },
  failed: { label: 'Failed', tone: 'bad' },
  cancelled: { label: 'Cancelled', tone: 'idle' },
}

function kindOf(status: string): Kind {
  switch (status) {
    case 'PROVISIONING':
    case 'RUNNING':
      return 'deploying'
    case 'SUCCEED':
      return 'deployed'
    case 'FAILED':
      return 'failed'
    case 'CANCELLING':
      return 'cancelling'
    case 'CANCELLED':
      return 'cancelled'
    default:
      // PENDING, and CREATED (a manual deploy waiting for its files).
      return 'queued'
  }
}

/** The status pill for a deploy, or for an app with none yet. */
export function deployInfo(job: Pick<DeployJob, 'status'> | null | undefined): { label: string; tone: Tone } {
  if (!job) return { label: 'No deploys', tone: 'idle' }
  return KINDS[kindOf(job.status)]
}

/** Still under way (queued, deploying or cancelling). */
export const isDeploying = (job: Pick<DeployJob, 'status'> | null | undefined) => !!job && deployInfo(job).tone === 'busy'

/** The app's latest deploy on its production branch. */
export const latestJob = (app: AppRecord): DeployJob | null => app.jobs[0] ?? null

/** "6 min", "under a minute", "1 hr 5 min": how long a finished deploy took. */
export function duration(job: Pick<DeployJob, 'startedAt' | 'endedAt'>): string | null {
  if (!job.startedAt || !job.endedAt) return null
  const minutes = Math.round((Date.parse(job.endedAt) - Date.parse(job.startedAt)) / 60_000)
  if (!Number.isFinite(minutes) || minutes < 0) return null
  if (minutes < 1) return 'under a minute'
  if (minutes < 60) return `${minutes} min`
  const rest = minutes % 60
  return `${Math.floor(minutes / 60)} hr${rest ? ` ${rest} min` : ''}`
}

/** The card's timing line: "Started 4 min ago", "Deployed 2 hr ago · took 6 min", "Failed 20 min ago". */
export function deployTiming(job: DeployJob | null, now: Date): string | null {
  if (!job) return null
  const kind = kindOf(job.status)
  const at = kind === 'deploying' || kind === 'queued' || kind === 'cancelling' ? job.startedAt : (job.endedAt ?? job.startedAt)
  if (!at) return null
  const when = ago(new Date(at), now)
  if (kind === 'deploying' || kind === 'cancelling') return `Started ${when}`
  if (kind === 'queued') return `Queued ${when}`
  if (kind === 'failed') return `Failed ${when}`
  if (kind === 'cancelled') return `Cancelled ${when}`
  const took = duration(job)
  return `Deployed ${when}${took ? ` · took ${took}` : ''}`
}

/** "Build #57". */
export const buildLabel = (job: Pick<DeployJob, 'id'>) => `Build #${job.id}`

/** What a deploy shipped, in a few words: the commit's first line, with GitHub's merge commits shortened to "PR #22 · t3/branch". */
export function commitTitle(job: Pick<DeployJob, 'commitMessage' | 'jobType'>): string | null {
  const msg = job.commitMessage
  if (!msg) return job.jobType === 'MANUAL' ? 'Manual deploy' : null
  const merge = /^Merge pull request #(\d+) from [^/\s]+\/(\S+)/.exec(msg)
  return merge ? `PR #${merge[1]} · ${merge[2]}` : msg
}

/** The card's second line: the branch and the commit being deployed ("main · AWS page: …"). */
export function commitLine(app: AppRecord): string | null {
  const job = latestJob(app)
  const what = job ? commitTitle(job) : null
  return [app.productionBranch, what].filter(Boolean).join(' · ') || null
}

/** "Today 9:14 AM", "Yesterday 6:02 PM", "Mon, Nov 9 8:40 AM": when a deploy started. */
export function whenLabel(iso: string | null, now: Date): string | null {
  if (!iso) return null
  const at = new Date(iso)
  if (Number.isNaN(at.getTime())) return null
  const days = dayDiff(at, now)
  const day = days === 0 ? 'Today' : days === 1 ? 'Yesterday' : `${weekdayShort(at)}, ${monthDay(at)}`
  return `${day} ${clockLabel(at.getHours() * 60 + at.getMinutes())}`
}

/** A deploy's line in the details sheet: "Today 9:14 AM · 6 min" (or "· Deploying" while it runs). */
export function jobWhen(job: DeployJob, now: Date): string {
  const when = whenLabel(job.startedAt, now)
  const tail = isDeploying(job) ? deployInfo(job).label : duration(job)
  return [when, tail].filter(Boolean).join(' · ') || deployInfo(job).label
}

/** Deploying first, then by most recent deploy, then by name. */
export function sortApps<T extends AppRecord>(list: T[]): T[] {
  const busy = (a: T) => (isDeploying(latestJob(a)) ? 0 : 1)
  const last = (a: T) => latestJob(a)?.startedAt ?? ''
  return [...list].sort((a, b) => busy(a) - busy(b) || last(b).localeCompare(last(a)) || a.name.localeCompare(b.name))
}

/** "1 deploying · 3 deployed" for the section's heading. */
export function appSummary(list: AppRecord[]): string {
  if (!list.length) return 'No apps'
  const counts = new Map<string, number>()
  for (const app of sortApps(list)) {
    const label = deployInfo(latestJob(app)).label.toLowerCase()
    counts.set(label, (counts.get(label) ?? 0) + 1)
  }
  return [...counts].map(([label, n]) => `${n} ${label}`).join(' · ')
}

/** The production branch's web address: Amplify serves each branch at <branch>.<defaultDomain> (slashes become dashes). */
export function appUrl(app: Pick<AppRecord, 'defaultDomain' | 'productionBranch'>): string | null {
  if (!app.defaultDomain || !app.productionBranch) return null
  return `https://${app.productionBranch.replace(/[^A-Za-z0-9-]/g, '-')}.${app.defaultDomain}`
}

/** The repository as a link, and a short name for it ("BrandonTRamos/Personal-Command-Center"). */
export function repoLink(app: Pick<AppRecord, 'repository'>): { href: string; label: string } | null {
  const url = app.repository
  if (!url || !/^https:\/\//i.test(url)) return null
  try {
    const { host, pathname } = new URL(url)
    const path = pathname.replace(/^\/+|\/+$/g, '').replace(/\.git$/, '')
    return { href: url, label: path || host }
  } catch {
    return null
  }
}

export const appConsoleUrl = (app: Pick<AppRecord, 'id' | 'region'>) =>
  `https://${app.region}.console.aws.amazon.com/amplify/apps/${app.id}/overview`
