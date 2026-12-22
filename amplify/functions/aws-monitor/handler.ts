import {
  AmplifyClient,
  GetAppCommand,
  ListJobsCommand,
  paginateListApps,
  paginateListBranches,
  type App,
  type Branch,
} from '@aws-sdk/client-amplify'
import {
  CostExplorerClient,
  GetCostAndUsageCommand,
  GetCostForecastCommand,
  type ResultByTime,
} from '@aws-sdk/client-cost-explorer'
import {
  DescribeRegionsCommand,
  EC2Client,
  paginateDescribeInstances,
  paginateDescribeInstanceStatus,
  RebootInstancesCommand,
  StartInstancesCommand,
  StopInstancesCommand,
  type DescribeInstancesCommandInput,
  type InstanceStatus,
  type Reservation,
} from '@aws-sdk/client-ec2'
import { env } from '$amplify/env/aws-monitor'
import type { Schema } from '../../data/resource'
import { sweep } from './inventory'
import { PAGE_SIZE } from '../../../src/lib/pageSize'
import { fromStoredApp, RECENT_JOBS, sameApp, toAppRecord, toStoredApp, type ApiJob, type AppRecord } from './amplify'
import { costsDue, costWindow, currencyOf, monthForecast, PROJECT_TAG, toCostBreakdown } from './costs'
import {
  controlError,
  controlRefusal,
  controlRequest,
  sameInstance,
  fromStored,
  regionInstances,
  STATE_AFTER,
  triggerOf,
  type Ec2Action,
  type InstanceRecord,
} from './ec2'
import { initDataClient } from '../../runtime/dataClient'

// Writes go through the data API so an open AWS page gets live updates.
const client = await initDataClient(env)
const costExplorer = new CostExplorerClient({ region: 'us-east-1' })

function regional<T>(make: (region: string) => T) {
  const cache = new Map<string, T>()
  return (region: string) => {
    let c = cache.get(region)
    if (!c) {
      c = make(region)
      cache.set(region, c)
    }
    return c
  }
}
const ec2 = regional((region) => new EC2Client({ region, maxAttempts: 2 }))
const amplify = regional((region) => new AmplifyClient({ region, maxAttempts: 3 }))
const COST_ROW = 'current'

let regionCache: { at: number; regions: string[] } | null = null
async function regions(): Promise<string[]> {
  if (regionCache && Date.now() - regionCache.at < 3_600_000) return regionCache.regions
  const res = await ec2(process.env.AWS_REGION ?? 'us-east-1').send(new DescribeRegionsCommand({}))
  const list = (res.Regions ?? [])
    .map((r) => r.RegionName)
    .filter((r): r is string => !!r)
    .sort()
  regionCache = { at: Date.now(), regions: list }
  return list
}

async function describe(region: string, input: DescribeInstancesCommandInput = {}): Promise<InstanceRecord[]> {
  const reservations: Reservation[] = []
  for await (const page of paginateDescribeInstances({ client: ec2(region) }, input))
    reservations.push(...(page.Reservations ?? []))
  if (!reservations.length) return []
  const statuses: InstanceStatus[] = []
  for await (const page of paginateDescribeInstanceStatus(
    { client: ec2(region) },
    { IncludeAllInstances: true, ...(input.InstanceIds && { InstanceIds: input.InstanceIds }) },
  ))
    statuses.push(...(page.InstanceStatuses ?? []))
  return regionInstances(region, reservations, statuses)
}

type WriteRes = { errors?: { message: string }[] | null }
async function upsert(write: (update: boolean) => Promise<WriteRes>, exists: boolean) {
  const res = await write(exists)
  if (!res.errors?.length) return
  const retry = await write(!exists)
  if (retry.errors?.length) throw new Error(retry.errors.map((e) => e.message).join('; '))
}

type LastAction = { lastAction: Ec2Action; lastActionAt: string }
const save = (rec: InstanceRecord | (InstanceRecord & LastAction), exists: boolean) =>
  upsert((u) => (u ? client.models.Ec2Instance.update(rec) : client.models.Ec2Instance.create(rec)), exists)

async function refreshInstance(instanceId: string, region: string) {
  const [fresh] = await describe(region, { InstanceIds: [instanceId] }).catch((err: { name?: string }) => {
    if (err?.name === 'InvalidInstanceID.NotFound') return []
    throw err
  })
  const { data: old } = await client.models.Ec2Instance.get({ id: instanceId })
  if (!fresh) {
    if (old) await client.models.Ec2Instance.delete({ id: instanceId })
    return
  }
  await save(fresh, !!old)
}

async function control(args: {
  action?: unknown
  instanceId?: unknown
  region?: unknown
}): Promise<{ state: string | null; error: string | null }> {
  const req = controlRequest(args)
  if ('error' in req) return { state: null, error: req.error }
  const { action, instanceId, region } = req
  try {
    if (!(await regions()).includes(region)) return { state: null, error: 'Not a region of this account.' }
    const [current] = await describe(region, { InstanceIds: [instanceId] })
    const refusal = controlRefusal(current, action)
    if (refusal) return { state: current?.state ?? null, error: refusal }

    let state: string | undefined
    if (action === 'start')
      state = (await ec2(region).send(new StartInstancesCommand({ InstanceIds: [instanceId] }))).StartingInstances?.[0]
        ?.CurrentState?.Name
    else if (action === 'stop')
      state = (await ec2(region).send(new StopInstancesCommand({ InstanceIds: [instanceId] }))).StoppingInstances?.[0]
        ?.CurrentState?.Name
    else await ec2(region).send(new RebootInstancesCommand({ InstanceIds: [instanceId] }))
    const after = state ?? STATE_AFTER[action]
    console.log('Control', { action, instanceId, region, state: after })
    const { data: old } = await client.models.Ec2Instance.get({ id: instanceId })
    await save({ ...current!, state: after, lastAction: action, lastActionAt: new Date().toISOString() }, !!old).catch(
      (err) => console.error('Could not record the action', err),
    )
    return { state: after, error: null }
  } catch (err) {
    console.error('Control failed', { action, instanceId, region }, err)
    return { state: null, error: controlError(err) }
  }
}

const listJobs = async (region: string, appId: string, branchName: string, maxResults: number): Promise<ApiJob[]> =>
  (await amplify(region).send(new ListJobsCommand({ appId, branchName, maxResults }))).jobSummaries ?? []

async function describeApp(region: string, app: App): Promise<AppRecord | null> {
  const appId = app.appId!
  const branches: Branch[] = []
  for await (const page of paginateListBranches({ client: amplify(region) }, { appId }))
    branches.push(...(page.branches ?? []))
  const draft = toAppRecord(region, app, branches, [], new Map())
  const production = draft?.productionBranch
  const [productionJobs, ...others] = await Promise.all([
    production ? listJobs(region, appId, production, RECENT_JOBS) : Promise.resolve([]),
    ...(draft?.branches ?? []).map((b) => listJobs(region, appId, b.name, 1)),
  ])
  return toAppRecord(
    region,
    app,
    branches,
    productionJobs,
    new Map((draft?.branches ?? []).map((b, i) => [b.name, others[i][0]])),
  )
}

async function regionApps(region: string): Promise<AppRecord[]> {
  const apps: App[] = []
  try {
    for await (const page of paginateListApps({ client: amplify(region) }, {})) apps.push(...(page.apps ?? []))
  } catch (err) {
    if ((err as { code?: string })?.code === 'ENOTFOUND') return []
    throw err
  }
  return (await Promise.all(apps.filter((a) => a.appId).map((a) => describeApp(region, a)))).filter(
    (r): r is AppRecord => r !== null,
  )
}

const saveApp = (rec: AppRecord, exists: boolean) => {
  const row = toStoredApp(rec)
  return upsert((u) => (u ? client.models.AmplifyApp.update(row) : client.models.AmplifyApp.create(row)), exists)
}

async function refreshApp(appId: string, region: string) {
  const app = await amplify(region)
    .send(new GetAppCommand({ appId }))
    .then((r) => r.app ?? null)
    .catch((err: { name?: string }) => {
      if (err?.name === 'NotFoundException') return null
      throw err
    })
  const { data: old } = await client.models.AmplifyApp.get({ id: appId })
  const fresh = app && (await describeApp(region, app))
  if (!fresh) {
    if (old) await client.models.AmplifyApp.delete({ id: appId })
    return
  }
  await saveApp(fresh, !!old)
}

type CostOutcome = 'updated' | 'recent' | 'failed'

async function refreshCosts(force: boolean): Promise<{ outcome: CostOutcome; error?: string }> {
  const now = new Date()
  const window = costWindow(now)
  const { data: row } = await client.models.AwsCost.get({ id: COST_ROW })
  if (!force && !costsDue(row?.syncedAt, now)) return { outcome: 'recent' }

  const write = async (fields: Omit<Schema['AwsCost']['type'], 'id' | 'createdAt' | 'updatedAt'>) => {
    const res = await (row
      ? client.models.AwsCost.update({ id: COST_ROW, ...fields })
      : client.models.AwsCost.create({ id: COST_ROW, ...fields }))
    if (res.errors?.length) throw new Error(res.errors.map((e) => e.message).join('; '))
  }

  try {
    const results: ResultByTime[] = []
    let token: string | undefined
    do {
      const page = await costExplorer.send(
        new GetCostAndUsageCommand({
          TimePeriod: { Start: window.start, End: window.end },
          Granularity: 'DAILY',
          Metrics: ['UnblendedCost'],
          GroupBy: [
            { Type: 'DIMENSION', Key: 'SERVICE' },
            { Type: 'TAG', Key: PROJECT_TAG },
          ],
          NextPageToken: token,
        }),
      )
      results.push(...(page.ResultsByTime ?? []))
      token = page.NextPageToken
    } while (token)
    const { days, projects } = toCostBreakdown(results)

    let forecast: number | null = null
    try {
      const res = await costExplorer.send(
        new GetCostForecastCommand({
          TimePeriod: { Start: window.today, End: window.forecastEnd },
          Granularity: 'MONTHLY',
          Metric: 'UNBLENDED_COST',
        }),
      )
      const rest = Number(res.Total?.Amount)
      if (Number.isFinite(rest)) forecast = monthForecast(days, window.today, rest)
    } catch (err) {
      console.warn('No cost forecast', err)
    }

    await write({
      syncedAt: now.toISOString(),
      error: null,
      asOf: window.today,
      currency: currencyOf(results),
      days: JSON.stringify(days),
      projects: projects ? JSON.stringify(projects) : null,
      monthForecast: forecast,
    })
    return { outcome: 'updated' }
  } catch (err) {
    console.error('Cost refresh failed', err)
    const error = costError(err)
    await write({ error }).catch((e) => console.error('Could not record the cost error', e))
    return { outcome: 'failed', error }
  }
}

const COST_ERRORS: Record<string, string> = {
  AccessDeniedException: "Cost Explorer refused access. Check the function's permissions.",
  LimitExceededException: 'Cost Explorer is busy. Try again in a minute.',
  DataUnavailableException: "Cost Explorer has no data yet. It's turned on per account and fills in within a day.",
}
const costError = (err: unknown) => {
  const name = (err as { name?: string })?.name ?? ''
  return COST_ERRORS[name] ?? `Couldn't load costs (${name || 'unknown error'}).`
}

export const handler = async (event: unknown) => {
  const trigger = triggerOf(event)
  if (trigger.kind === 'state-change') {
    console.log('State change', trigger)
    await refreshInstance(trigger.instanceId, trigger.region)
    return undefined
  }
  if (trigger.kind === 'deploy-change') {
    console.log('Deploy change', trigger)
    await refreshApp(trigger.appId, trigger.region)
    return undefined
  }
  if (trigger.kind === 'control') return control(trigger.args)

  const enabled = regions()
  const instances = sweep(enabled, {
    label: 'Instances',
    load: describe,
    read: fromStored,
    same: sameInstance,
    save,
    list: (nextToken) => client.models.Ec2Instance.list({ limit: PAGE_SIZE, nextToken }),
    remove: (id) => client.models.Ec2Instance.delete({ id }),
  })
  const apps = sweep(enabled.catch(regions), {
    label: 'Apps',
    load: regionApps,
    read: fromStoredApp,
    same: sameApp,
    save: saveApp,
    list: (nextToken) => client.models.AmplifyApp.list({ limit: PAGE_SIZE, nextToken }),
    remove: (id) => client.models.AmplifyApp.delete({ id }),
  })
  if (trigger.kind === 'check') {
    const [failed, appsFailed, costs] = await Promise.all([
      instances.catch((err) => {
        console.error('Instance check failed', err)
        return null
      }),
      apps.catch((err) => {
        console.error('App check failed', err)
        return null
      }),
      trigger.costs ? refreshCosts(false) : Promise.resolve(null),
    ])
    return {
      checkedAt: new Date().toISOString(),
      error: failed === null ? "Couldn't reach EC2." : failed.length ? `Couldn't check ${failed.join(', ')}.` : null,
      appsError:
        appsFailed === null
          ? "Couldn't reach Amplify."
          : appsFailed.length
            ? `Couldn't check ${appsFailed.join(', ')}.`
            : null,
      costs: costs?.outcome ?? null,
      costError: costs?.error ?? null,
    }
  }
  await Promise.all([instances, apps, refreshCosts(true)])
  return undefined
}
