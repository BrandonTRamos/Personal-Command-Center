import {
  appUrl,
  buildLabel,
  commitTitle,
  deployInfo,
  isDeploying,
  runningKind,
  type AmplifyApp,
  type DeployJob,
  type RunningKind,
} from './amplifyApps'
import { healthInfo, type Instance } from './aws'
import { ago } from './events'

export type AwsProblem =
  /** `job` is the failed deploy, `next` a newer one still queued or running. */
  | { kind: 'deploy'; app: AmplifyApp; job: DeployJob; next: DeployJob | null }
  | { kind: 'instance'; instance: Instance; health: string }

const failedAt = (job: DeployJob) => job.endedAt ?? job.startedAt

function deployProblem(app: AmplifyApp): Extract<AwsProblem, { kind: 'deploy' }> | null {
  // Jobs are newest first. A cancelled deploy changed nothing, so the one before it still decides.
  const last = app.jobs.findIndex((j) => ['ok', 'bad'].includes(deployInfo(j).tone))
  const job = app.jobs[last]
  if (!job || deployInfo(job).tone !== 'bad') return null
  return { kind: 'deploy', app, job, next: app.jobs.slice(0, last).find(isDeploying) ?? null }
}

/** What's broken now, from data already loaded. The AWS page and its summary on More both use it. */
export function awsProblems(instances: Instance[] | null, apps: AmplifyApp[] | null): AwsProblem[] {
  const deploys = (apps ?? [])
    .flatMap((app) => deployProblem(app) ?? [])
    .sort((a, b) => (failedAt(b.job) ?? '').localeCompare(failedAt(a.job) ?? ''))
  const unhealthy = (instances ?? [])
    .flatMap((instance) => {
      const health = healthInfo(instance)
      return health?.tone === 'bad' ? [{ kind: 'instance' as const, instance, health: health.label }] : []
    })
    .sort((a, b) => (a.instance.name ?? a.instance.id).localeCompare(b.instance.name ?? b.instance.id))
  return [...deploys, ...unhealthy]
}

/** What the newer deploy is doing, and the word that leads into its time. */
const NEXT: Record<RunningKind, { doing: string; since: string }> = {
  deploying: { doing: 'New deploy running', since: ', started' },
  queued: { doing: 'New deploy queued', since: '' },
  cancelling: { doing: 'New deploy being cancelled', since: ', started' },
}

function nextText(next: DeployJob, now: Date): string | null {
  const kind = runningKind(next)
  if (!kind) return null
  const { doing, since } = NEXT[kind]
  return next.startedAt ? `${doing}${since} ${ago(new Date(next.startedAt), now)}` : doing
}

/**
 * The card's words, always with a time. `checkedAt` is the last check that reached every region, or null while saved
 * data is all there is.
 */
export function problemText(
  problem: AwsProblem,
  now: Date,
  checkedAt: Date | null,
): { title: string; detail: string; next: string | null } {
  if (problem.kind === 'deploy') {
    const { app, job, next } = problem
    const at = failedAt(job)
    return {
      title: `${app.name} deploy failed`,
      detail: `${at ? ago(new Date(at), now) : 'Time unknown'} · ${commitTitle(job) ?? buildLabel(job)}`,
      next: next && nextText(next, now),
    }
  }
  const { instance, health } = problem
  const when = checkedAt
    ? `Checked ${ago(checkedAt, now)}`
    : instance.updatedAt
      ? `Last updated ${ago(new Date(instance.updatedAt), now)}`
      : 'Time unknown'
  return { title: `${instance.name ?? instance.id} is unhealthy`, detail: `${health} · ${when}`, next: null }
}

/** Whose details to open. */
export type AwsTarget = { kind: AwsProblem['kind']; id: string }

/** What the card's buttons are called and open. `url` is the app itself, when it has an address. */
export function problemActions(problem: AwsProblem): {
  name: string
  see: string
  target: AwsTarget
  url: string | null
} {
  if (problem.kind === 'deploy') {
    const { app } = problem
    return { name: app.name, see: 'See deploy', target: { kind: 'deploy', id: app.id }, url: appUrl(app) }
  }
  const { id, name } = problem.instance
  return { name: name ?? id, see: 'See instance', target: { kind: 'instance', id }, url: null }
}
