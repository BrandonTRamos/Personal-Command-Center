import { getAmplifyDataClientConfig } from '@aws-amplify/backend/function/runtime'
import { Amplify } from 'aws-amplify'
import { generateClient } from 'aws-amplify/data'
import {
  AmplifyClient,
  GetAppCommand,
  ListJobsCommand,
  paginateListApps,
  paginateListBranches,
  type App,
  type Branch,
} from '@aws-sdk/client-amplify'
import { CostExplorerClient, GetCostAndUsageCommand, GetCostForecastCommand, type ResultByTime } from '@aws-sdk/client-cost-explorer'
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
import { PAGE_SIZE } from '../../../src/lib/pageSize'
import { fromStoredApp, RECENT_JOBS, sameApp, toAppRecord, toStoredApp, type ApiJob, type AppRecord } from './amplify'
import { costsDue, costWindow, currencyOf, monthForecast, PROJECT_TAG, toCostBreakdown } from './costs'
import {
  controlError,
  controlRefusal,
  controlRequest,
  diffInstances,
  diffRecords,
  fromStored,
  regionInstances,
  STATE_AFTER,
  triggerOf,
  type Ec2Action,
  type InstanceRecord,
} from './ec2'

const { resourceConfig, libraryOptions } = await getAmplifyDataClientConfig(env)
Amplify.configure(resourceConfig, libraryOptions)
// Writes go through the data API (not straight to DynamoDB) so an open AWS page gets them as live updates.
const client = generateClient<Schema>({ authMode: 'iam' })

// Cost Explorer has one endpoint, in us-east-1.
const costExplorer = new CostExplorerClient({ region: 'us-east-1' })
const ec2Clients = new Map<string, EC2Client>()
const ec2 = (region: string) => {
  if (!ec2Clients.has(region)) ec2Clients.set(region, new EC2Client({ region, maxAttempts: 2 }))
  return ec2Clients.get(region)!
}

const amplifyClients = new Map<string, AmplifyClient>()
const amplify = (region: string) => {
  if (!amplifyClients.has(region)) amplifyClients.set(region, new AmplifyClient({ region, maxAttempts: 3 }))
  return amplifyClients.get(region)!
}

const COST_ROW = 'current'

/** The account's enabled regions, kept for an hour while the function stays warm. */
let regionCache: { at: number; regions: string[] } | null = null
async function regions(): Promise<string[]> {
  if (regionCache && Date.now() - regionCache.at < 3_600_000) return regionCache.regions
  const home = process.env.AWS_REGION ?? 'us-east-1'
  const res = await ec2(home).send(new DescribeRegionsCommand({}))
  const list = (res.Regions ?? []).map((r) => r.RegionName).filter((r): r is string => !!r).sort()
  regionCache = { at: Date.now(), regions: list }
  return list
}

async function describe(region: string, input: DescribeInstancesCommandInput = {}): Promise<InstanceRecord[]> {
  const reservations: Reservation[] = []
  for await (const page of paginateDescribeInstances({ client: ec2(region) }, input)) reservations.push(...(page.Reservations ?? []))
  if (!reservations.length) return []
  const statuses: InstanceStatus[] = []
  for await (const page of paginateDescribeInstanceStatus(
    { client: ec2(region) },
    { IncludeAllInstances: true, ...(input.InstanceIds && { InstanceIds: input.InstanceIds }) },
  )) {
    statuses.push(...(page.InstanceStatuses ?? []))
  }
  return regionInstances(region, reservations, statuses)
}

async function storedInstances(): Promise<InstanceRecord[]> {
  const rows: InstanceRecord[] = []
  let nextToken: string | null | undefined
  do {
    const res = await client.models.Ec2Instance.list({ limit: PAGE_SIZE, nextToken })
    if (res.errors?.length) throw new Error(res.errors.map((e) => e.message).join('; '))
    rows.push(...res.data.map((r) => fromStored(r)))
    nextToken = res.nextToken
  } while (nextToken)
  return rows
}

type LastAction = { lastAction: Ec2Action; lastActionAt: string }

async function save(rec: InstanceRecord | (InstanceRecord & LastAction), exists: boolean) {
  const write = exists ? client.models.Ec2Instance.update(rec) : client.models.Ec2Instance.create(rec)
  const res = await write
  if (!res.errors?.length) return
  // Another run (the schedule, a state change, a second device) wrote it first: try the other way once.
  const retry = await (exists ? client.models.Ec2Instance.create(rec) : client.models.Ec2Instance.update(rec))
  if (retry.errors?.length) throw new Error(retry.errors.map((e) => e.message).join('; '))
}

/** Looks at every region and makes the stored instances match. Returns the regions that couldn't be checked. */
async function sweepInstances(): Promise<string[]> {
  const all = await regions()
  const results = await Promise.allSettled(all.map((r) => describe(r)))
  const checked: string[] = []
  const failed: string[] = []
  const fresh: InstanceRecord[] = []
  results.forEach((res, i) => {
    if (res.status === 'fulfilled') {
      checked.push(all[i])
      fresh.push(...res.value)
    } else {
      failed.push(all[i])
      console.error(`Couldn't check ${all[i]}`, res.reason)
    }
  })
  const { create, update, remove } = diffInstances(await storedInstances(), fresh, checked)
  await Promise.all([
    ...create.map((r) => save(r, false)),
    ...update.map((r) => save(r, true)),
    ...remove.map((id) => client.models.Ec2Instance.delete({ id })),
  ])
  if (create.length + update.length + remove.length) {
    console.log('Instances changed', { created: create.length, updated: update.length, removed: remove.length })
  }
  return failed
}

/** An EC2 state change (from EventBridge): refreshes that one instance straight away. */
async function refreshInstance(instanceId: string, region: string) {
  const [fresh] = await describe(region, { InstanceIds: [instanceId] }).catch((err: { name?: string }) => {
    // Gone already (terminated long enough ago): the next sweep tidies it up.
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

/**
 * Starts, stops or reboots one instance for the app. Checks the instance's control tag first (IAM checks it again),
 * then writes the state AWS answered with and the action, so every open app shows "Stopping" at once.
 */
async function control(args: { action?: unknown; instanceId?: unknown; region?: unknown }): Promise<{ state: string | null; error: string | null }> {
  const req = controlRequest(args)
  if ('error' in req) return { state: null, error: req.error }
  const { action, instanceId, region } = req
  try {
    if (!(await regions()).includes(region)) return { state: null, error: 'Not a region of this account.' }
    const [current] = await describe(region, { InstanceIds: [instanceId] })
    const refusal = controlRefusal(current, action)
    if (refusal) return { state: current?.state ?? null, error: refusal }

    let state: string | undefined
    if (action === 'start') {
      const res = await ec2(region).send(new StartInstancesCommand({ InstanceIds: [instanceId] }))
      state = res.StartingInstances?.[0]?.CurrentState?.Name
    } else if (action === 'stop') {
      const res = await ec2(region).send(new StopInstancesCommand({ InstanceIds: [instanceId] }))
      state = res.StoppingInstances?.[0]?.CurrentState?.Name
    } else {
      await ec2(region).send(new RebootInstancesCommand({ InstanceIds: [instanceId] }))
    }
    const after = state ?? STATE_AFTER[action]
    console.log('Control', { action, instanceId, region, state: after })
    const { data: old } = await client.models.Ec2Instance.get({ id: instanceId })
    await save({ ...current!, state: after, lastAction: action, lastActionAt: new Date().toISOString() }, !!old).catch((err) =>
      // The action itself worked: the next check or state change brings the row up to date.
      console.error('Could not record the action', err),
    )
    return { state: after, error: null }
  } catch (err) {
    console.error('Control failed', { action, instanceId, region }, err)
    return { state: null, error: controlError(err) }
  }
}

// ---------- Amplify apps ----------

async function listJobs(region: string, appId: string, branchName: string, max: number): Promise<ApiJob[]> {
  const res = await amplify(region).send(new ListJobsCommand({ appId, branchName, maxResults: max }))
  return res.jobSummaries ?? []
}

/** One app's record: its branches, the production branch's recent deploys and every other branch's latest. */
async function describeApp(region: string, app: App): Promise<AppRecord | null> {
  const appId = app.appId!
  const branches: Branch[] = []
  for await (const page of paginateListBranches({ client: amplify(region) }, { appId })) branches.push(...(page.branches ?? []))
  const draft = toAppRecord(region, app, branches, [], new Map())
  const production = draft?.productionBranch
  const [productionJobs, ...others] = await Promise.all([
    production ? listJobs(region, appId, production, RECENT_JOBS) : Promise.resolve([]),
    ...(draft?.branches ?? []).map((b) => listJobs(region, appId, b.name, 1)),
  ])
  const latest = new Map((draft?.branches ?? []).map((b, i) => [b.name, others[i][0]]))
  return toAppRecord(region, app, branches, productionJobs, latest)
}

/** Every Amplify app in one region. A region without Amplify (no endpoint) has none. */
async function regionApps(region: string): Promise<AppRecord[]> {
  const apps: App[] = []
  try {
    for await (const page of paginateListApps({ client: amplify(region) }, {})) apps.push(...(page.apps ?? []))
  } catch (err) {
    if ((err as { code?: string })?.code === 'ENOTFOUND') return []
    throw err
  }
  const records = await Promise.all(apps.filter((a) => a.appId).map((a) => describeApp(region, a)))
  return records.filter((r): r is AppRecord => r !== null)
}

async function storedApps(): Promise<AppRecord[]> {
  const rows: AppRecord[] = []
  let nextToken: string | null | undefined
  do {
    const res = await client.models.AmplifyApp.list({ limit: PAGE_SIZE, nextToken })
    if (res.errors?.length) throw new Error(res.errors.map((e) => e.message).join('; '))
    rows.push(...res.data.map((r) => fromStoredApp(r)))
    nextToken = res.nextToken
  } while (nextToken)
  return rows
}

async function saveApp(rec: AppRecord, exists: boolean) {
  const row = toStoredApp(rec)
  const res = await (exists ? client.models.AmplifyApp.update(row) : client.models.AmplifyApp.create(row))
  if (!res.errors?.length) return
  // A deploy event and a check wrote it at the same moment: try the other way once.
  const retry = await (exists ? client.models.AmplifyApp.create(row) : client.models.AmplifyApp.update(row))
  if (retry.errors?.length) throw new Error(retry.errors.map((e) => e.message).join('; '))
}

/** Looks at every region and makes the stored Amplify apps match. Returns the regions that couldn't be checked. */
async function sweepApps(): Promise<string[]> {
  const all = await regions()
  const results = await Promise.allSettled(all.map((r) => regionApps(r)))
  const checked: string[] = []
  const failed: string[] = []
  const fresh: AppRecord[] = []
  results.forEach((res, i) => {
    if (res.status === 'fulfilled') {
      checked.push(all[i])
      fresh.push(...res.value)
    } else {
      failed.push(all[i])
      console.error(`Couldn't check Amplify in ${all[i]}`, res.reason)
    }
  })
  const { create, update, remove } = diffRecords(await storedApps(), fresh, checked, sameApp)
  await Promise.all([
    ...create.map((r) => saveApp(r, false)),
    ...update.map((r) => saveApp(r, true)),
    ...remove.map((id) => client.models.AmplifyApp.delete({ id })),
  ])
  if (create.length + update.length + remove.length) {
    console.log('Apps changed', { created: create.length, updated: update.length, removed: remove.length })
  }
  return failed
}

/** A deploy started or finished (from EventBridge): refreshes that one app straight away. */
async function refreshApp(appId: string, region: string) {
  const app = await amplify(region)
    .send(new GetAppCommand({ appId }))
    .then((res) => res.app ?? null)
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

/**
 * Fetches daily costs (per service and project, in one query) and the month's forecast into the AwsCost row: usually two
 * Cost Explorer requests at $0.01 each, plus one per extra page of results.
 */
async function refreshCosts(force: boolean): Promise<{ outcome: CostOutcome; error?: string }> {
  const now = new Date()
  const window = costWindow(now)
  const { data: row } = await client.models.AwsCost.get({ id: COST_ROW })
  if (!force && !costsDue(row?.syncedAt, now)) return { outcome: 'recent' }

  const write = async (fields: Omit<Schema['AwsCost']['type'], 'id' | 'createdAt' | 'updatedAt'>) => {
    const res = await (row ? client.models.AwsCost.update({ id: COST_ROW, ...fields }) : client.models.AwsCost.create({ id: COST_ROW, ...fields }))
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
          // Cost Explorer allows two groupings: service, then the project cost allocation tag.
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
      // Not enough history yet, or the last moments of the month: show no forecast.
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

function costError(err: unknown): string {
  const name = (err as { name?: string })?.name ?? ''
  if (name === 'AccessDeniedException') return "Cost Explorer refused access. Check the function's permissions."
  if (name === 'LimitExceededException') return 'Cost Explorer is busy. Try again in a minute.'
  if (name === 'DataUnavailableException') return "Cost Explorer has no data yet. It's turned on per account and fills in within a day."
  return `Couldn't load costs (${name || 'unknown error'}).`
}

export const handler = async (event: unknown) => {
  const trigger = triggerOf(event)

  if (trigger.kind === 'state-change') {
    console.log('State change', trigger)
    await refreshInstance(trigger.instanceId, trigger.region)
    return
  }

  if (trigger.kind === 'deploy-change') {
    console.log('Deploy change', trigger)
    await refreshApp(trigger.appId, trigger.region)
    return
  }

  if (trigger.kind === 'control') return control(trigger.args)

  if (trigger.kind === 'check') {
    const [failed, appsFailed, costs] = await Promise.all([
      sweepInstances().catch((err) => {
        console.error('Instance check failed', err)
        return null
      }),
      sweepApps().catch((err) => {
        console.error('App check failed', err)
        return null
      }),
      trigger.costs ? refreshCosts(false) : Promise.resolve(null),
    ])
    return {
      checkedAt: new Date().toISOString(),
      error: failed === null ? "Couldn't reach EC2." : failed.length ? `Couldn't check ${failed.join(', ')}.` : null,
      appsError: appsFailed === null ? "Couldn't reach Amplify." : appsFailed.length ? `Couldn't check ${appsFailed.join(', ')}.` : null,
      costs: costs?.outcome ?? null,
      costError: costs?.error ?? null,
    }
  }

  // Once a day: costs, and EC2 and Amplify sweeps so the saved lists stay current even when the page isn't opened.
  await Promise.all([sweepInstances(), sweepApps(), refreshCosts(true)])
}
