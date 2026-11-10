// EC2 instances as the AWS page shows them, with no AWS imports so it can be tested (and shared with the app).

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
}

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
    name: inst.Tags?.find((t) => t.Key === 'Name')?.Value?.trim() || null,
    instanceType: inst.InstanceType ?? null,
    state: inst.State?.Name ?? 'unknown',
    systemStatus: status?.SystemStatus?.Status ?? null,
    instanceStatus: status?.InstanceStatus?.Status ?? null,
    publicIp: inst.PublicIpAddress ?? null,
    privateIp: inst.PrivateIpAddress ?? null,
    launchedAt: launched && !Number.isNaN(launched.getTime()) ? launched.toISOString() : null,
    platform: inst.PlatformDetails ?? null,
    zone: inst.Placement?.AvailabilityZone ?? null,
  }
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
]

/** A stored row (which has extra fields such as updatedAt, and may leave unset ones out) as an InstanceRecord. */
export function fromStored(row: Partial<Record<keyof InstanceRecord, string | null>> & { id: string }): InstanceRecord {
  const rec = { id: row.id } as InstanceRecord
  for (const f of FIELDS) (rec as Record<string, string | null>)[f] = row[f] ?? null
  if (!rec.state) rec.state = 'unknown'
  if (!rec.region) rec.region = ''
  return rec
}

export const sameInstance = (a: InstanceRecord, b: InstanceRecord) => FIELDS.every((f) => a[f] === b[f])

/**
 * What to write so the stored rows match a fresh look at AWS. Only rows in `checked` regions can be removed: a region
 * that couldn't be reached keeps its rows rather than losing them.
 */
export function diffInstances(stored: InstanceRecord[], fresh: InstanceRecord[], checked: Iterable<string>) {
  const regions = new Set(checked)
  const old = new Map(stored.map((r) => [r.id, r]))
  const seen = new Set(fresh.map((r) => r.id))
  return {
    create: fresh.filter((r) => !old.has(r.id)),
    update: fresh.filter((r) => old.has(r.id) && !sameInstance(old.get(r.id)!, r)),
    remove: stored.filter((r) => !seen.has(r.id) && regions.has(r.region)).map((r) => r.id),
  }
}

/** What started the function: the app's live check, an EC2 state change, or the 6-hour schedule. */
export type Trigger =
  | { kind: 'check'; costs: boolean }
  | { kind: 'state-change'; instanceId: string; region: string }
  | { kind: 'schedule' }

export const STATE_CHANGE = 'EC2 Instance State-change Notification'

export function triggerOf(event: unknown): Trigger {
  const e = (event ?? {}) as {
    arguments?: { costs?: boolean | null }
    info?: { fieldName?: string }
    fieldName?: string
    'detail-type'?: string
    region?: string
    detail?: { 'instance-id'?: string }
  }
  if (e.info?.fieldName || e.fieldName || e.arguments) return { kind: 'check', costs: e.arguments?.costs === true }
  if (e['detail-type'] === STATE_CHANGE && e.detail?.['instance-id'] && e.region) {
    return { kind: 'state-change', instanceId: e.detail['instance-id'], region: e.region }
  }
  return { kind: 'schedule' }
}
