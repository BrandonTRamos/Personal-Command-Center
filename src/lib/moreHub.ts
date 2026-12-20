import type { Account, Balance, Note, NoteFollowUp, Order, OrderStatus, Task } from '../data/types'
import { deployInfo, isDeploying, latestJob, type AmplifyApp } from './amplifyApps'
import { healthInfo, isChanging, money, periodDays, sumDays, type CostSnapshot, type Instance } from './aws'
import { isBooked } from './booking'
import { MAINTENANCE_JOB_COUNT, maintenanceGroups, sectionsForGroups } from './maintenance'
import { isClosed, staleBanner } from './netWorth'
import { newResearch, researchQueue, shownNotes } from './notes'
import { ordersSummary, outstandingGroups } from './orders'
import type { PushState } from './pushRegistration'

export type HubBadgeTone = 'danger' | 'ok' | 'busy' | 'neutral'
export type HubBadge = { label: string; tone: HubBadgeTone }
export type NotesHubSummary = { subtitle: string; badge: HubBadge | null }
export type HouseHubSummary = { subtitle: string; badge: HubBadge | null }
export type OrdersHubSummary = { subtitle: string; dots: OrderStatus[] }
export type NetWorthHubSummary = { subtitle: string; badge: HubBadge | null }
export type AwsHubSummary = { subtitle: string; tone: 'ok' | 'busy' | 'danger' | 'muted' }

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export function notesHubSummary(notes: Note[], followUps: NoteFollowUp[]): NotesHubSummary {
  const shown = shownNotes(notes)
  if (!shown.length) return { subtitle: 'Capture ideas and research', badge: null }
  const unseen = newResearch(shown, followUps).length,
    researching = researchQueue(shown).length,
    base = count(shown.length, 'note')
  if (unseen)
    return { subtitle: `${base} · ${unseen} research ready`, badge: { label: `${unseen} new`, tone: 'danger' } }
  if (researching)
    return {
      subtitle: `${base} · ${researching} waiting on research`,
      badge: { label: `${researching} researching`, tone: 'busy' },
    }
  return { subtitle: base, badge: null }
}

const HOUSE_PARTS = 3

export function houseHubSummary(allTasks: Task[], today: string): HouseHubSummary {
  const groups = maintenanceGroups(allTasks)
  if (!groups.length) return { subtitle: `Import ${MAINTENANCE_JOB_COUNT} maintenance jobs`, badge: null }
  const active = groups.filter((g) => !g.archived),
    sections = sectionsForGroups(groups, today)
  const overdue = sections.overdue.length,
    dueToday = sections.today.length,
    needsDates = sections.needsScheduling.length
  const booked = active.filter((g) => g.current && isBooked(g.current)).length
  const parts = [
    overdue && `${overdue} overdue`,
    dueToday && `${dueToday} due today`,
    needsDates && `${needsDates} ${needsDates === 1 ? 'needs date' : 'need dates'}`,
    overdue && booked && `${booked} booked`,
  ].filter(Boolean) as string[]
  const badge: HubBadge | null = overdue
    ? { label: `${overdue} overdue`, tone: 'danger' }
    : booked
      ? { label: `${booked} booked`, tone: 'ok' }
      : null
  return {
    subtitle: parts.length
      ? parts.slice(0, HOUSE_PARTS).join(' · ')
      : `${count(active.length, 'active job')} · All scheduled`,
    badge,
  }
}

export function ordersHubSummary(orders: Order[] | null, today: string): OrdersHubSummary {
  if (!orders) return { subtitle: 'What’s on the way and when it arrives', dots: [] }
  return {
    subtitle: ordersSummary(orders, today),
    dots: outstandingGroups(orders)
      .map((g) => g.status)
      .slice(0, 4),
  }
}

const AMOUNTS_HIDDEN = 'Amounts hidden here'

export function netWorthHubSummary(
  accounts: Account[] | null,
  balances: Balance[] | null,
  today: string,
): NetWorthHubSummary {
  if (!accounts) return { subtitle: `What you own and owe · ${AMOUNTS_HIDDEN}`, badge: null }
  const open = accounts.filter((a) => !isClosed(a, today)).length
  if (!open) return { subtitle: `Add what you own and owe · ${AMOUNTS_HIDDEN}`, badge: null }
  const stale = balances ? (staleBanner(accounts, balances, today)?.count ?? 0) : 0
  return {
    subtitle: `${count(open, 'account')} · ${AMOUNTS_HIDDEN}`,
    badge: stale ? { label: `${stale} stale`, tone: 'neutral' } : null,
  }
}

const AWS_FALLBACK: AwsHubSummary = { subtitle: 'Instances, apps and costs', tone: 'muted' }

export function awsHubSummary(
  instances: Instance[] | null,
  apps: AmplifyApp[] | null,
  cost: CostSnapshot | null,
): AwsHubSummary {
  const parts: string[] = []
  let danger = false,
    busy = false
  if (instances) {
    const live = instances.filter((i) => i.state !== 'terminated')
    parts.push(live.length ? `${live.filter((i) => i.state === 'running').length}/${live.length} EC2 up` : 'No EC2')
    danger ||= live.some((i) => healthInfo(i)?.tone === 'bad')
    busy ||= live.some((i) => isChanging(i.state))
  }
  if (apps?.length) {
    const jobs = apps.map(latestJob)
    const failed = jobs.filter((j) => j && deployInfo(j).tone === 'bad').length,
      deploying = jobs.filter(isDeploying).length
    parts.push(failed ? `${failed} deploy failed` : deploying ? `${deploying} deploying` : 'Deploys OK')
    danger ||= failed > 0
    busy ||= deploying > 0
  }
  if (cost?.asOf) parts.push(`${money(sumDays(periodDays(cost, 'month')), cost.currency)} MTD`)
  return parts.length ? { subtitle: parts.join(' · '), tone: danger ? 'danger' : busy ? 'busy' : 'ok' } : AWS_FALLBACK
}

export const pushRowLabel = (state: PushState | null) =>
  state === 'on' ? 'Push on' : state === 'off' || state === 'blocked' ? 'Push off' : 'Settings'
