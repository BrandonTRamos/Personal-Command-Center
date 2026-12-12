// What the AWS page shows: instance states and health, and costs per period and service. Pure, so it's tested.
import { addUtcDays, monthStartOf, nextMonthStart, type CostDay, type ProjectCosts } from '../../amplify/functions/aws-monitor/costs'
import { actionsFor, CONTROL_TAG, fromStored, type Ec2Action, type InstanceRecord } from '../../amplify/functions/aws-monitor/ec2'
import { dayDiff, fromISODate, monthDay, monthLong, weekdayShort } from './dates'
import { ago } from './events'
import { clockLabel } from './timeline'

export type { CostDay, Ec2Action, InstanceRecord, ProjectCosts }
export { actionsFor, CONTROL_TAG }

/** An instance as the app shows it: the stored record plus the last action sent from the app. */
export type Instance = InstanceRecord & {
  lastAction: Ec2Action | null
  /** ISO datetime. */
  lastActionAt: string | null
}

/** An Ec2Instance row (or a saved copy of one) as an Instance. */
export function toInstance(row: Parameters<typeof fromStored>[0] & { lastAction?: string | null; lastActionAt?: string | null }): Instance {
  const action = row.lastAction as Ec2Action | null | undefined
  return {
    ...fromStored(row),
    lastAction: action === 'start' || action === 'stop' || action === 'reboot' ? action : null,
    lastActionAt: row.lastActionAt ?? null,
  }
}

/** The AwsCost row as the app uses it. */
export type CostSnapshot = {
  syncedAt: string | null
  error: string | null
  /** UTC day the costs were fetched on. */
  asOf: string | null
  currency: string
  days: CostDay[]
  monthForecast: number | null
  /**
   * The same days per project (`project` tag; '' = Unallocated). Null when not available: rows and saved copies from
   * before projects were fetched. Empty when there were no charges at all.
   */
  projects: ProjectCosts[] | null
}

export type Tone = 'ok' | 'busy' | 'idle' | 'bad'

// ---------- Instances ----------

const STATES: Record<string, { label: string; tone: Tone; order: number }> = {
  running: { label: 'Running', tone: 'ok', order: 0 },
  pending: { label: 'Starting', tone: 'busy', order: 1 },
  stopping: { label: 'Stopping', tone: 'busy', order: 1 },
  'shutting-down': { label: 'Terminating', tone: 'busy', order: 1 },
  stopped: { label: 'Stopped', tone: 'idle', order: 2 },
  terminated: { label: 'Terminated', tone: 'idle', order: 3 },
}

export function stateInfo(state: string): { label: string; tone: Tone } {
  const known = STATES[state]
  if (known) return { label: known.label, tone: known.tone }
  return { label: state ? state[0].toUpperCase() + state.slice(1) : 'Unknown', tone: 'idle' }
}

/** AWS's two status checks, only while running ("2/2 checks passed", as the EC2 console says). */
export function healthInfo(rec: Pick<InstanceRecord, 'state' | 'systemStatus' | 'instanceStatus'>): { label: string; tone: Tone } | null {
  if (rec.state !== 'running') return null
  const checks = [rec.systemStatus, rec.instanceStatus]
  const failed = checks.filter((c) => c === 'impaired').length
  if (failed) return { label: `${failed} of 2 checks failed`, tone: 'bad' }
  if (checks.every((c) => c === 'ok')) return { label: '2/2 checks passed', tone: 'ok' }
  if (checks.includes('initializing')) return { label: 'Checks starting', tone: 'busy' }
  return { label: 'Checks pending', tone: 'busy' }
}

/** "Up 3 days" for a running instance, from when it last started. */
export function uptime(rec: Pick<InstanceRecord, 'state' | 'launchedAt'>, now: Date): string | null {
  if (rec.state !== 'running' || !rec.launchedAt) return null
  const minutes = Math.floor((now.getTime() - Date.parse(rec.launchedAt)) / 60_000)
  if (!Number.isFinite(minutes) || minutes < 0) return null
  if (minutes < 60) return `Up ${Math.max(1, minutes)} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 48) return `Up ${hours} hr`
  return `Up ${Math.floor(hours / 24)} days`
}

/** Starting or stopping: the page checks more often until it settles. */
export const isChanging = (state: string) => state === 'pending' || state === 'stopping' || state === 'shutting-down'

/** "Stopped 2 min ago", for an instance stopped from the app (AWS doesn't say when other stops happened). */
export function stoppedSince(rec: Pick<Instance, 'state' | 'lastAction' | 'lastActionAt'>, now: Date): string | null {
  if (rec.state !== 'stopped' || rec.lastAction !== 'stop' || !rec.lastActionAt) return null
  return `Stopped ${ago(new Date(rec.lastActionAt), now)}`
}

const PAST: Record<Ec2Action, string> = { start: 'Started', stop: 'Stopped', reboot: 'Rebooted' }

/** "Stopped from Command Center · Today 9:14 AM": the last action sent from the app. */
export function lastActionLabel(rec: Pick<Instance, 'lastAction' | 'lastActionAt'>, now: Date): string | null {
  if (!rec.lastAction || !rec.lastActionAt) return null
  const at = new Date(rec.lastActionAt)
  if (Number.isNaN(at.getTime())) return null
  const days = dayDiff(at, now)
  const day = days === 0 ? 'Today' : days === 1 ? 'Yesterday' : `${weekdayShort(at)}, ${monthDay(at)}`
  return `${PAST[rec.lastAction]} from Command Center · ${day} ${clockLabel(at.getHours() * 60 + at.getMinutes())}`
}

export const ACTION_LABELS: Record<Ec2Action, { label: string; busy: string }> = {
  start: { label: 'Start', busy: 'Starting…' },
  stop: { label: 'Stop', busy: 'Stopping…' },
  reboot: { label: 'Reboot', busy: 'Rebooting…' },
}

/** The "Are you sure?" step for Stop and Reboot; null for Start, which goes straight through. */
export function confirmFor(
  rec: Pick<Instance, 'id' | 'name' | 'publicIp' | 'elasticIp' | 'autoScalingGroup'>,
  action: Ec2Action,
): { title: string; message: string; confirmLabel: string } | null {
  const name = rec.name ?? rec.id
  if (action === 'reboot') {
    return {
      title: `Reboot ${name}?`,
      message: "It restarts straight away and can't be reached for a minute or two. Its IP addresses stay the same.",
      confirmLabel: 'Reboot',
    }
  }
  if (action !== 'stop') return null
  const parts = ['It will shut down. Anything running on it stops, and you can start it again from here.']
  if (rec.publicIp && !rec.elasticIp) parts.push(`Its public IP (${rec.publicIp}) will change when it starts again.`)
  if (rec.autoScalingGroup) parts.push(`It's in the Auto Scaling group ${rec.autoScalingGroup}, which may start a replacement.`)
  return { title: `Stop ${name}?`, message: parts.join(' '), confirmLabel: 'Stop' }
}

/** Running first, then changing, stopped and terminated; by name within each. */
export function sortInstances<T extends InstanceRecord>(list: T[]): T[] {
  const order = (r: T) => STATES[r.state]?.order ?? 2
  return [...list].sort((a, b) => order(a) - order(b) || (a.name ?? a.id).localeCompare(b.name ?? b.id))
}

/** "1 running · 2 stopped" (terminated ones, which AWS removes within the hour, aren't counted). */
export function instanceSummary(list: InstanceRecord[]): string {
  if (!list.length) return 'No instances'
  const counts = new Map<string, number>()
  for (const r of sortInstances(list)) {
    if (r.state === 'terminated') continue
    const label = stateInfo(r.state).label.toLowerCase()
    counts.set(label, (counts.get(label) ?? 0) + 1)
  }
  return [...counts].map(([label, n]) => `${n} ${label}`).join(' · ') || 'No instances'
}

export const instanceConsoleUrl = (r: Pick<InstanceRecord, 'id' | 'region'>) =>
  `https://${r.region}.console.aws.amazon.com/ec2/home?region=${r.region}#InstanceDetails:instanceId=${r.id}`

export const COST_EXPLORER_URL = 'https://us-east-1.console.aws.amazon.com/costmanagement/home#/cost-explorer'

// ---------- Costs ----------

export type CostPeriod = 'yesterday' | 'week' | 'month'

export const COST_PERIODS: { id: CostPeriod; label: string }[] = [
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'week', label: '7 days' },
  { id: 'month', label: 'Month' },
]

/** First and last day (inclusive) of a period, counted from the day the costs were fetched. */
export function periodRange(asOf: string, period: CostPeriod): { from: string; to: string } {
  const yesterday = addUtcDays(asOf, -1)
  if (period === 'yesterday') return { from: yesterday, to: yesterday }
  if (period === 'week') return { from: addUtcDays(asOf, -7), to: yesterday }
  return { from: monthStartOf(asOf), to: asOf }
}

/** The period's days, with a zero day for any Cost Explorer left out. */
export function periodDays(snapshot: CostSnapshot, period: CostPeriod): CostDay[] {
  if (!snapshot.asOf) return []
  const { from, to } = periodRange(snapshot.asOf, period)
  const byDate = new Map(snapshot.days.map((d) => [d.date, d]))
  const out: CostDay[] = []
  for (let day = from; day <= to; day = addUtcDays(day, 1)) out.push(byDate.get(day) ?? { date: day, total: 0, services: {} })
  return out
}

export const sumDays = (days: CostDay[]) => days.reduce((s, d) => s + d.total, 0)

export type ServiceCost = {
  name: string
  label: string
  amount: number
  share: number
  /** Its colour, 1–SERVICE_COLORS (`--series-N`); null for Other and services without one (shown grey). */
  slot: number | null
}

/** How many services get a colour of their own (the validated palette's first six: `--series-1` to `--series-6`). */
export const SERVICE_COLORS = 6

/**
 * Each service's colour, by how much it cost over all the fetched days (most first), so a service keeps its colour
 * when the period changes. Services past the first SERVICE_COLORS get none.
 */
export function serviceSlots(days: CostDay[]): Map<string, number> {
  const totals = new Map<string, number>()
  for (const d of days) for (const [name, amount] of Object.entries(d.services)) totals.set(name, (totals.get(name) ?? 0) + amount)
  const ranked = [...totals].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, SERVICE_COLORS)
  return new Map(ranked.map(([name], i) => [name, i + 1]))
}

/**
 * Cost per service over some days, largest first. Services under half a cent, and any past the first `max`, are
 * added up as "Other". `share` is each one's part of the total (0–1), for the bars; `slots` (serviceSlots) colours
 * them.
 */
export function serviceBreakdown(days: CostDay[], max = 6, slots: Map<string, number> = new Map()): ServiceCost[] {
  const totals = new Map<string, number>()
  for (const d of days) for (const [name, amount] of Object.entries(d.services)) totals.set(name, (totals.get(name) ?? 0) + amount)
  const sorted = [...totals].sort((a, b) => b[1] - a[1])
  const shown = sorted.filter(([, amount], i) => i < max && Math.abs(amount) >= 0.005)
  const other = sorted.filter((entry) => !shown.includes(entry)).reduce((s, [, amount]) => s + amount, 0)
  const total = Math.max(sortedTotal(sorted), 0)
  const rows = shown.map(([name, amount]) => ({ name, label: serviceLabel(name), amount, slot: slots.get(name) ?? null }))
  if (Math.abs(other) >= 0.005) rows.push({ name: 'Other', label: 'Other', amount: other, slot: null })
  return rows.map((r) => ({ ...r, share: total > 0 ? Math.max(0, r.amount) / total : 0 }))
}

const sortedTotal = (entries: [string, number][]) => entries.reduce((s, [, n]) => s + Math.max(n, 0), 0)

const SERVICE_NAMES: Record<string, string> = {
  'Amazon Elastic Compute Cloud - Compute': 'EC2 instances',
  'EC2 - Other': 'EC2 disks, IPs & other',
  'Amazon Simple Storage Service': 'S3',
  'Amazon Simple Notification Service': 'SNS',
  'Amazon Simple Queue Service': 'SQS',
  'Amazon Simple Email Service': 'SES',
  'Amazon Virtual Private Cloud': 'VPC',
  'Amazon Elastic Container Service': 'ECS',
  'Amazon Elastic Container Registry Public': 'ECR Public',
  'Amazon EC2 Container Registry (ECR)': 'ECR',
  'Amazon Relational Database Service': 'RDS',
  'Amazon Elastic Load Balancing': 'Load balancing',
  'Elastic Load Balancing': 'Load balancing',
  AmazonCloudWatch: 'CloudWatch',
  'AWS Key Management Service': 'KMS',
  'AWS Cost Explorer': 'Cost Explorer',
}

/** Cost Explorer's service names, shortened ("Amazon Simple Storage Service" → "S3", "AWS Amplify" → "Amplify"). */
export function serviceLabel(name: string): string {
  return SERVICE_NAMES[name] ?? name.replace(/^(Amazon|AWS)\s+/, '')
}

const currencyFormat = (currency: string) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format
const usd = currencyFormat('USD')

/** "$7.12"; an amount under a cent shows as "<$0.01" rather than "$0.00". */
export function money(n: number, currency = 'USD'): string {
  const format = currency === 'USD' ? usd : currencyFormat(currency)
  if (n > 0 && n < 0.005) return `<${format(0.01)}`
  return format(Math.abs(n) < 0.005 ? 0 : n)
}

const day = (iso: string) => fromISODate(iso)

/** "Mon, Nov 9" · "Nov 3 – 9" · "November so far". */
export function periodTitle(asOf: string, period: CostPeriod): string {
  const { from, to } = periodRange(asOf, period)
  if (period === 'yesterday') return `${weekdayShort(day(to))}, ${monthDay(day(to))}`
  if (period === 'week') {
    const sameMonth = from.slice(0, 7) === to.slice(0, 7)
    return `${monthDay(day(from))} – ${sameMonth ? Number(to.slice(8)) : monthDay(day(to))}`
  }
  return `${monthLong(day(asOf))} so far`
}

/**
 * The line under the period's total: the month's forecast, or a daily average to compare with. The forecast is the
 * whole account's, so a project's view (`forecast` false) shows its daily average this month so far instead.
 */
export function periodNote(snapshot: CostSnapshot, period: CostPeriod, forecast = true): string | null {
  const asOf = snapshot.asOf
  if (!asOf) return null
  if (period === 'month') {
    if (forecast) {
      return snapshot.monthForecast === null ? null : `On track for ${money(snapshot.monthForecast, snapshot.currency)} by month end`
    }
    // Days before today; today is still filling in.
    const before = periodDays(snapshot, 'month').filter((d) => d.date < asOf)
    return before.length === 0 ? null : `About ${money(sumDays(before) / before.length, snapshot.currency)} a day so far`
  }
  const average = sumDays(periodDays(snapshot, 'week')) / 7
  return period === 'week'
    ? `About ${money(average, snapshot.currency)} a day`
    : `7-day average ${money(average, snapshot.currency)} a day`
}

export type Bar = {
  date: string
  /** Null for days still to come this month. */
  total: number | null
  /** The day (or days) the total above covers. */
  highlight: boolean
  /** Today, which Cost Explorer is still filling in. */
  partial: boolean
}

/**
 * Daily bars under the total: every day of the month for Month (later days empty), else the last 7 days, with
 * yesterday picked out for Yesterday.
 */
export function chartBars(snapshot: CostSnapshot, period: CostPeriod): Bar[] {
  const asOf = snapshot.asOf
  if (!asOf) return []
  const byDate = new Map(snapshot.days.map((d) => [d.date, d.total]))
  const yesterday = addUtcDays(asOf, -1)
  const [from, to] = period === 'month' ? [monthStartOf(asOf), addUtcDays(nextMonthStart(asOf), -1)] : [addUtcDays(asOf, -7), yesterday]
  const bars: Bar[] = []
  for (let date = from; date <= to; date = addUtcDays(date, 1)) {
    bars.push({
      date,
      total: date > asOf ? null : (byDate.get(date) ?? 0),
      highlight: period !== 'yesterday' || date === yesterday,
      partial: date === asOf,
    })
  }
  return bars
}

/** Label under a bar: the day of the month, only every few days for a whole month so they fit. */
export function barLabel(bars: Bar[], i: number): string | null {
  const d = bars[i].date
  if (bars.length <= 7) return weekdayShort(day(d)).slice(0, 2)
  const n = Number(d.slice(8))
  return n === 1 || n % 5 === 0 ? String(n) : null
}

// ---------- Costs by project ----------

/** Readable names for known `project` tag values; any other value shows as it is. */
const PROJECT_NAMES: Record<string, string> = {
  'command-center': 'Command Center',
  'wellbeing-app': 'Wellbeing App',
  wellbeing: 'Wellbeing',
  'family-photos': 'Family Photos',
}

export const UNALLOCATED = 'Unallocated'

/** A `project` tag value's name: known ones spelled out, '' (no tag) as Unallocated, others unchanged. */
export function projectLabel(project: string): string {
  if (project === '') return UNALLOCATED
  return PROJECT_NAMES[project] ?? project
}

export type ProjectOption = { project: string; label: string; total: number }

/**
 * The projects to pick from, as found in the fetched days: by spend over all of them (most first), Unallocated last.
 * Every tag value is its own project, even when two look alike; a clash of names adds the tag value to tell them apart.
 */
export function projectOptions(snapshot: CostSnapshot): ProjectOption[] {
  const options = (snapshot.projects ?? []).map((p) => ({ project: p.project, label: projectLabel(p.project), total: sumDays(p.days) }))
  const counts = new Map<string, number>()
  for (const o of options) counts.set(o.label, (counts.get(o.label) ?? 0) + 1)
  return options
    .map((o) => (counts.get(o.label)! > 1 && o.project !== '' ? { ...o, label: `${o.label} (${o.project})` } : o))
    .sort((a, b) => Number(a.project === '') - Number(b.project === '') || b.total - a.total || a.label.localeCompare(b.label))
}

/**
 * The costs to show for a project (null: All projects): its days in place of the account's, and no forecast, which
 * is the whole account's. Null when that project isn't in the data (no projects yet, or gone after a refresh).
 */
export function projectView(snapshot: CostSnapshot, project: string | null): CostSnapshot | null {
  if (project === null) return snapshot
  const found = snapshot.projects?.find((p) => p.project === project)
  return found ? { ...snapshot, days: found.days, monthForecast: null } : null
}

const isCostDay = (d: unknown): d is CostDay => {
  const day = d as CostDay
  return (
    typeof day === 'object' && day !== null && typeof day.date === 'string' && typeof day.total === 'number' &&
    typeof day.services === 'object' && day.services !== null && !Array.isArray(day.services)
  )
}

/** Stored or saved project costs, checked; null when missing or damaged (shown as not available, never as zero). */
export function toProjects(value: unknown): ProjectCosts[] | null {
  let parsed = value
  if (typeof value === 'string') {
    try {
      parsed = JSON.parse(value)
    } catch {
      return null
    }
  }
  if (!Array.isArray(parsed)) return null
  const ok = parsed.every(
    (p) => typeof p === 'object' && p !== null && typeof p.project === 'string' && Array.isArray(p.days) && p.days.every(isCostDay),
  )
  return ok ? (parsed as ProjectCosts[]) : null
}

/** A cost snapshot saved on the device, which may come from an app version without project costs. */
export function fromSavedCost(saved: CostSnapshot): CostSnapshot {
  return { ...saved, projects: toProjects(saved.projects) }
}

/** The AwsCost row as stored (days as JSON) to a CostSnapshot. A damaged days field shows as no days. */
export function toCostSnapshot(row: {
  syncedAt?: string | null
  error?: string | null
  asOf?: string | null
  currency?: string | null
  days?: string | null
  projects?: string | null
  monthForecast?: number | null
}): CostSnapshot {
  let days: CostDay[] = []
  try {
    const parsed = JSON.parse(row.days ?? '[]') as unknown
    if (Array.isArray(parsed)) days = parsed as CostDay[]
  } catch {
    // Leave empty.
  }
  return {
    syncedAt: row.syncedAt ?? null,
    error: row.error ?? null,
    asOf: row.asOf ?? null,
    currency: row.currency || 'USD',
    days,
    monthForecast: row.monthForecast ?? null,
    projects: row.projects ? toProjects(row.projects) : null,
  }
}
