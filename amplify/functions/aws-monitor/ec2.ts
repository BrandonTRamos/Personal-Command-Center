// EC2 instances as the AWS page shows them, with no AWS imports so it can be tested (and shared with the app).
import { DEPLOY_CHANGE } from './amplify'

/** One instance as stored in the Ec2Instance model (id = the instance id). */
export type InstanceRecord = {
  id: string
  region: string
  /** The instance's Name tag. */
  name: string | null
  instanceType: string | null
  /** pending, running, stopping, stopped, shutting-down or terminated. */
  state: string
  /** AWS's two status checks: ok, impaired, initializing, insufficient-data or not-applicable (when not running). */
  systemStatus: string | null
  instanceStatus: string | null
  publicIp: string | null
  privateIp: string | null
  /** ISO datetime the instance last started. */
  launchedAt: string | null
  /** e.g. "Linux/UNIX" or "Windows". */
  platform: string | null
  zone: string | null
  /** Tagged CONTROL_TAG = true: the app may start, stop and reboot it (IAM allows only these). */
  controllable: boolean
  /** Its public IP is an Elastic IP, so it survives a stop. */
  elasticIp: boolean
  /** The Auto Scaling group it belongs to, which may replace it when stopped. */
  autoScalingGroup: string | null
}

/** The tag that lets the app control an instance (value "true"). The IAM policy in backend.ts checks the same tag. */
export const CONTROL_TAG = 'command-center:control'
const ASG_TAG = 'aws:autoscaling:groupName'

type Tags = { Key?: string; Value?: string }[] | undefined
const tagValue = (tags: Tags, key: string) => tags?.find((t) => t.Key === key)?.Value?.trim() || null
export const isControlTagged = (tags: Tags) => tagValue(tags, CONTROL_TAG)?.toLowerCase() === 'true'

/** The parts of the EC2 API's Instance this uses (DescribeInstances). */
export type ApiInstance = {
  InstanceId?: string
  InstanceType?: string
  State?: { Name?: string }
  Tags?: { Key?: string; Value?: string }[]
  PublicIpAddress?: string
  PrivateIpAddress?: string
  LaunchTime?: Date | string
  PlatformDetails?: string
  Placement?: { AvailabilityZone?: string }
  NetworkInterfaces?: { Association?: { PublicIp?: string; IpOwnerId?: string } }[]
}

/** The parts of the EC2 API's InstanceStatus this uses (DescribeInstanceStatus). */
export type ApiStatus = {
  InstanceId?: string
  SystemStatus?: { Status?: string }
  InstanceStatus?: { Status?: string }
}

export function toInstanceRecord(region: string, inst: ApiInstance, status?: ApiStatus): InstanceRecord | null {
  if (!inst.InstanceId) return null
  const launched = inst.LaunchTime ? new Date(inst.LaunchTime) : null
  return {
    id: inst.InstanceId,
    region,
    name: tagValue(inst.Tags, 'Name'),
    instanceType: inst.InstanceType ?? null,
    state: inst.State?.Name ?? 'unknown',
    systemStatus: status?.SystemStatus?.Status ?? null,
    instanceStatus: status?.InstanceStatus?.Status ?? null,
    publicIp: inst.PublicIpAddress ?? null,
    privateIp: inst.PrivateIpAddress ?? null,
    launchedAt: launched && !Number.isNaN(launched.getTime()) ? launched.toISOString() : null,
    platform: inst.PlatformDetails ?? null,
    zone: inst.Placement?.AvailabilityZone ?? null,
    controllable: isControlTagged(inst.Tags),
    elasticIp: hasElasticIp(inst),
    autoScalingGroup: tagValue(inst.Tags, ASG_TAG),
  }
}

/** An auto-assigned public IP is owned by "amazon"; an Elastic IP by the account that allocated it. */
function hasElasticIp(inst: ApiInstance): boolean {
  if (!inst.PublicIpAddress) return false
  return !!inst.NetworkInterfaces?.some(({ Association: a }) => a?.PublicIp === inst.PublicIpAddress && !!a?.IpOwnerId && a.IpOwnerId !== 'amazon')
}

/** All instances in one region's DescribeInstances pages, with their status checks. */
export function regionInstances(region: string, reservations: { Instances?: ApiInstance[] }[], statuses: ApiStatus[]): InstanceRecord[] {
  const byId = new Map(statuses.map((s) => [s.InstanceId, s]))
  return reservations
    .flatMap((r) => r.Instances ?? [])
    .map((i) => toInstanceRecord(region, i, byId.get(i.InstanceId)))
    .filter((r): r is InstanceRecord => r !== null)
}

const FIELDS: (keyof InstanceRecord)[] = [
  'region',
  'name',
  'instanceType',
  'state',
  'systemStatus',
  'instanceStatus',
  'publicIp',
  'privateIp',
  'launchedAt',
  'platform',
  'zone',
  'controllable',
  'elasticIp',
  'autoScalingGroup',
]

const FLAGS = new Set<keyof InstanceRecord>(['controllable', 'elasticIp'])

type StoredRow = { id: string } & { [K in keyof InstanceRecord]?: InstanceRecord[K] | null }

/** A stored row (which has extra fields such as updatedAt, and may leave unset ones out) as an InstanceRecord. */
export function fromStored(row: StoredRow): InstanceRecord {
  const rec = { id: row.id } as Record<string, unknown>
  for (const f of FIELDS) rec[f] = row[f] ?? (FLAGS.has(f) ? false : null)
  if (!rec.state) rec.state = 'unknown'
  if (!rec.region) rec.region = ''
  return rec as InstanceRecord
}

export const sameInstance = (a: InstanceRecord, b: InstanceRecord) => FIELDS.every((f) => a[f] === b[f])

/**
 * What to write so stored rows (EC2 instances, Amplify apps) match a fresh look at AWS. Only rows in `checked` regions
 * can be removed: a region that couldn't be reached keeps its rows rather than losing them.
 */
export function diffRecords<T extends { id: string; region: string }>(stored: T[], fresh: T[], checked: Iterable<string>, same: (a: T, b: T) => boolean) {
  const regions = new Set(checked)
  const old = new Map(stored.map((r) => [r.id, r]))
  const seen = new Set(fresh.map((r) => r.id))
  return {
    create: fresh.filter((r) => !old.has(r.id)),
    update: fresh.filter((r) => old.has(r.id) && !same(old.get(r.id)!, r)),
    remove: stored.filter((r) => !seen.has(r.id) && regions.has(r.region)).map((r) => r.id),
  }
}

export const diffInstances = (stored: InstanceRecord[], fresh: InstanceRecord[], checked: Iterable<string>) =>
  diffRecords(stored, fresh, checked, sameInstance)

// ---------- Start, stop and reboot ----------

export type Ec2Action = 'start' | 'stop' | 'reboot'
export const EC2_ACTIONS: Ec2Action[] = ['start', 'stop', 'reboot']

/** What can be done to an instance in this state: start a stopped one, stop or reboot a running one. */
export function actionsFor(state: string): Ec2Action[] {
  if (state === 'stopped') return ['start']
  if (state === 'running') return ['stop', 'reboot']
  return []
}

/** The state an action leaves an instance in straight away (AWS's answer, when it gives one, wins). */
export const STATE_AFTER: Record<Ec2Action, string> = { start: 'pending', stop: 'stopping', reboot: 'running' }

const INSTANCE_ID = /^i-[0-9a-f]{8,17}$/
const REGION = /^[a-z]{2}(-[a-z]+)+-\d$/

export type ControlRequest = { action: Ec2Action; instanceId: string; region: string }

/** The controlEc2 mutation's arguments, checked; or why they can't be used. */
export function controlRequest(args: { action?: unknown; instanceId?: unknown; region?: unknown }): ControlRequest | { error: string } {
  const { action, instanceId, region } = args
  if (typeof action !== 'string' || !EC2_ACTIONS.includes(action as Ec2Action)) return { error: 'Unknown action.' }
  if (typeof instanceId !== 'string' || !INSTANCE_ID.test(instanceId)) return { error: 'Not an instance id.' }
  if (typeof region !== 'string' || !REGION.test(region)) return { error: 'Not a region.' }
  return { action: action as Ec2Action, instanceId, region }
}

/** Why the controls can't act on an instance as it is now (null: go ahead). */
export function controlRefusal(rec: InstanceRecord | undefined, action: Ec2Action): string | null {
  if (!rec) return "That instance doesn't exist any more."
  if (!rec.controllable) return `This instance isn't tagged ${CONTROL_TAG} = true.`
  if (!actionsFor(rec.state).includes(action)) {
    const verb = action === 'start' ? 'started' : action === 'stop' ? 'stopped' : 'rebooted'
    return `It's ${rec.state} right now, so it can't be ${verb}.`
  }
  return null
}

/** An AWS error from Start/Stop/RebootInstances in a sentence for the app (AWS's own reason where it's useful). */
export function controlError(err: unknown): string {
  const { name = '', message = '' } = (err ?? {}) as { name?: string; message?: string }
  // AWS adds an encoded blob to this one; the reason is always the tag condition.
  if (name === 'UnauthorizedOperation') return `AWS refused: the instance isn't tagged ${CONTROL_TAG} = true.`
  if (name === 'InvalidInstanceID.NotFound') return "That instance doesn't exist any more."
  const reason = message.trim().replace(/\s+/g, ' ').slice(0, 300)
  if (reason) return `AWS refused: ${reason}`
  return `Couldn't reach AWS (${name || 'unknown error'}).`
}

/** What started the function: the app's live check, an action from the app, an EC2 state change, an Amplify deploy, or the schedule. */
export type Trigger =
  | { kind: 'check'; costs: boolean }
  | { kind: 'control'; args: { action?: unknown; instanceId?: unknown; region?: unknown } }
  | { kind: 'state-change'; instanceId: string; region: string }
  | { kind: 'deploy-change'; appId: string; region: string }
  | { kind: 'schedule' }

export const STATE_CHANGE = 'EC2 Instance State-change Notification'

export function triggerOf(event: unknown): Trigger {
  const e = (event ?? {}) as {
    arguments?: { costs?: boolean | null; action?: unknown; instanceId?: unknown; region?: unknown }
    info?: { fieldName?: string }
    fieldName?: string
    'detail-type'?: string
    region?: string
    detail?: { 'instance-id'?: string; appId?: string }
  }
  const field = e.info?.fieldName ?? e.fieldName
  if (field === 'controlEc2') return { kind: 'control', args: e.arguments ?? {} }
  if (field || e.arguments) return { kind: 'check', costs: e.arguments?.costs === true }
  if (e['detail-type'] === STATE_CHANGE && e.detail?.['instance-id'] && e.region) {
    return { kind: 'state-change', instanceId: e.detail['instance-id'], region: e.region }
  }
  if (e['detail-type'] === DEPLOY_CHANGE && e.detail?.appId && e.region) {
    return { kind: 'deploy-change', appId: e.detail.appId, region: e.region }
  }
  return { kind: 'schedule' }
}
