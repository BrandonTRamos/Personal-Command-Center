// The phone's More hub: what each tile says at a glance (Notes, House, Orders, Net worth, AWS). Pure, so it's tested.
// No DOM or AWS calls: AWS figures come from the device's saved copies only, and Net worth never shows an amount.
import type { Account, Balance, Note, NoteFollowUp, Order, OrderStatus, Task } from '../data/types'
import { deployInfo, isDeploying, latestJob, type AmplifyApp } from './amplifyApps'
import { healthInfo, isChanging, money, periodDays, sumDays, type CostSnapshot, type Instance } from './aws'
import { isBooked } from './booking'
import { MAINTENANCE_JOB_COUNT, maintenanceGroups, maintenanceSections } from './maintenance'
import { isClosed, staleBanner } from './netWorth'
import { newResearch, researchQueue, shownNotes } from './notes'
import { ordersSummary, outstandingGroups } from './orders'
import type { PushState } from './pushRegistration'

export type HubBadgeTone = 'danger' | 'ok' | 'busy' | 'neutral'
export type HubBadge = { label: string; tone: HubBadgeTone }

export type NotesHubSummary = { subtitle: string; badge: HubBadge | null }
export type HouseHubSummary = { subtitle: string; badge: HubBadge | null }
export type OrdersHubSummary = {
  subtitle: string
  /** Up to 4 distinct outstanding statuses, most urgent first (OPEN_ORDER), for the tile's status dots. */
  dots: OrderStatus[]
}
export type NetWorthHubSummary = {
  /** Never contains a dollar amount or `$`. */
  subtitle: string
  badge: HubBadge | null
}
export type AwsHubSummary = { subtitle: string; tone: 'ok' | 'busy' | 'danger' | 'muted' }

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** "5 notes · 2 research ready" with a "2 new" badge; "1 researching" while research is still to come. */
export function notesHubSummary(notes: Note[], followUps: NoteFollowUp[]): NotesHubSummary {
  const shown = shownNotes(notes)
  if (!shown.length) return { subtitle: 'Capture ideas and research', badge: null }
  const unseen = newResearch(shown, followUps).length
  const researching = researchQueue(shown).length
  const base = count(shown.length, 'note')
  if (unseen) return { subtitle: `${base} · ${unseen} research ready`, badge: { label: `${unseen} new`, tone: 'danger' } }
  if (researching) return { subtitle: `${base} · ${researching} waiting on research`, badge: { label: `${researching} researching`, tone: 'busy' } }
  return { subtitle: base, badge: null }
}

/** The House line keeps to this many parts so it fits the tile's two lines at 375px. */
const HOUSE_PARTS = 3

/** "1 overdue · 2 due today · 4 need dates" with an overdue (else booked) badge, or the import before any Job exists. */
export function houseHubSummary(allTasks: Task[], today: string): HouseHubSummary {
  const groups = maintenanceGroups(allTasks)
  if (!groups.length) return { subtitle: `Import ${MAINTENANCE_JOB_COUNT} maintenance jobs`, badge: null }
  const active = groups.filter((g) => !g.archived)
  const sections = maintenanceSections(allTasks, today)
  const overdue = sections.overdue.length
  const dueToday = sections.today.length
  const needsDates = sections.needsScheduling.length
  const booked = active.filter((g) => g.current && isBooked(g.current)).length

  const parts: string[] = []
  if (overdue) parts.push(`${overdue} overdue`)
  if (dueToday) parts.push(`${dueToday} due today`)
  if (needsDates) parts.push(`${needsDates} ${needsDates === 1 ? 'needs date' : 'need dates'}`)
  // With overdue in the badge, booked Jobs go in the line instead.
  if (overdue && booked) parts.push(`${booked} booked`)

  const badge: HubBadge | null = overdue
    ? { label: `${overdue} overdue`, tone: 'danger' }
    : booked
      ? { label: `${booked} booked`, tone: 'ok' }
      : null
  const subtitle = parts.length ? parts.slice(0, HOUSE_PARTS).join(' · ') : `${count(active.length, 'active job')} · All scheduled`
  return { subtitle, badge }
}

/** The Orders screen's summary line and a dot per status on the way; the page's description before any are saved here. */
export function ordersHubSummary(orders: Order[] | null, today: string): OrdersHubSummary {
  if (!orders) return { subtitle: 'What’s on the way and when it arrives', dots: [] }
  return { subtitle: ordersSummary(orders, today), dots: outstandingGroups(orders).map((g) => g.status).slice(0, 4) }
}

const AMOUNTS_HIDDEN = 'Amounts hidden here'

/**
 * "9 accounts · Amounts hidden here" with a "1 stale" badge. Never reads an amount: Balances only say how fresh each
 * Account is, so no dollar figure can reach the More hub.
 */
export function netWorthHubSummary(accounts: Account[] | null, balances: Balance[] | null, today: string): NetWorthHubSummary {
  if (!accounts) return { subtitle: `What you own and owe · ${AMOUNTS_HIDDEN}`, badge: null }
  const open = accounts.filter((a) => !isClosed(a, today)).length
  if (!open) return { subtitle: `Add what you own and owe · ${AMOUNTS_HIDDEN}`, badge: null }
  // Balances not saved on this device yet (a partial copy): unknown, not "no balance yet" for every Account.
  const stale = balances ? (staleBanner(accounts, balances, today)?.count ?? 0) : 0
  return {
    subtitle: `${count(open, 'account')} · ${AMOUNTS_HIDDEN}`,
    badge: stale ? { label: `${stale} stale`, tone: 'neutral' } : null,
  }
}

const AWS_FALLBACK: AwsHubSummary = { subtitle: 'Instances, apps and costs', tone: 'muted' }

/**
 * "2/3 EC2 up · Deploys OK · $24.80 MTD" from the device's saved copies (null = none saved). Danger for a failed
 * production deploy or a failing status check, busy while a deploy runs or an instance starts or stops.
 */
export function awsHubSummary(instances: Instance[] | null, apps: AmplifyApp[] | null, cost: CostSnapshot | null): AwsHubSummary {
  const parts: string[] = []
  let danger = false
  let busy = false

  if (instances) {
    const live = instances.filter((i) => i.state !== 'terminated')
    const running = live.filter((i) => i.state === 'running').length
    parts.push(live.length ? `${running}/${live.length} EC2 up` : 'No EC2')
    danger ||= live.some((i) => healthInfo(i)?.tone === 'bad')
    busy ||= live.some((i) => isChanging(i.state))
  }

  if (apps?.length) {
    const jobs = apps.map(latestJob)
    const failed = jobs.filter((j) => j && deployInfo(j).tone === 'bad').length
    const deploying = jobs.filter(isDeploying).length
    parts.push(failed ? `${failed} deploy failed` : deploying ? `${deploying} deploying` : 'Deploys OK')
    danger ||= failed > 0
    busy ||= deploying > 0
  }

  if (cost?.asOf) parts.push(`${money(sumDays(periodDays(cost, 'month')), cost.currency)} MTD`)

  if (!parts.length) return AWS_FALLBACK
  return { subtitle: parts.join(' · '), tone: danger ? 'danger' : busy ? 'busy' : 'ok' }
}

/**
 * The Notifications & Settings row's value: this device's push state in two words, or just "Settings" while it's
 * being checked (null), can't be verified or isn't possible here (demo mode, a browser without push).
 */
export function pushRowLabel(state: PushState | null): string {
  if (state === 'on') return 'Push on'
  if (state === 'off' || state === 'blocked') return 'Push off'
  return 'Settings'
}
