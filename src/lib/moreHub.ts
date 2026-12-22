import type { Account, Balance, Note, NoteFollowUp, Order, Task } from '../data/types'
import { isDeploying, latestJob, type AmplifyApp } from './amplifyApps'
import { isChanging, money, periodDays, sumDays, type CostSnapshot, type Instance } from './aws'
import { awsProblems } from './awsProblems'
import { isBooked } from './booking'
import { MAINTENANCE_JOB_COUNT, maintenanceGroups, sectionsForGroups } from './maintenance'
import { isClosed, staleBanner } from './netWorth'
import { newResearch, researchQueue, shownNotes } from './notes'
import { ordersByArrival } from './orders'
import type { PushState } from './pushRegistration'
import { awsWords, lateOrdersWords } from './railCounts'

/** What a status means: something new, something late or failed, or Out of date. */
export type HubTone = 'new' | 'late' | 'outOfDate'
/** One row on More. `status` is what's waiting, in words. Anything else worth saying is in `description`. */
export type HubSummary = { description: string; status: { words: string; tone: HubTone } | null }

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export function notesHubSummary(notes: Note[], followUps: NoteFollowUp[]): HubSummary {
  const shown = shownNotes(notes)
  if (!shown.length) return { description: 'Capture ideas and research', status: null }
  const fresh = newResearch(shown, followUps)
  const researching = researchQueue(shown).length
  const words = fresh.length === 1 && fresh[0].kind === 'answer' ? '1 answer' : `${fresh.length} new`
  return {
    description: count(shown.length, 'note') + (researching ? `, ${researching} being researched` : ''),
    status: fresh.length ? { words, tone: 'new' } : null,
  }
}

export function houseHubSummary(allTasks: Task[], today: string): HubSummary {
  const groups = maintenanceGroups(allTasks)
  if (!groups.length) return { description: `${MAINTENANCE_JOB_COUNT} maintenance jobs to import`, status: null }
  const active = groups.filter((g) => !g.archived)
  const sections = sectionsForGroups(groups, today)
  const overdue = sections.overdue.length
  const dueToday = sections.today.length
  const needDates = sections.needsScheduling.length
  const booked = active.filter((g) => g.current && isBooked(g.current)).length
  const parts = [
    !dueToday && !needDates && count(active.length, 'active job'),
    dueToday && `${dueToday} due today`,
    needDates && count(needDates, 'needs a date', 'need dates'),
    booked && `${booked} booked`,
    !overdue && !dueToday && !needDates && !booked && 'all scheduled',
  ]
  return {
    description: parts.filter(Boolean).join(', '),
    status: overdue ? { words: `${overdue} overdue`, tone: 'late' } : null,
  }
}

export function ordersHubSummary(orders: Order[] | null, today: string): HubSummary {
  if (!orders) return { description: 'What’s on the way and when it arrives', status: null }
  const groups = ordersByArrival(orders, today)
  const dueToday = groups.find((g) => g.id === 'today')?.orders.length
  const open = groups.reduce((n, g) => n + g.orders.length, 0)
  const words = lateOrdersWords(orders, today)
  return {
    description: open ? `${open} on the way${dueToday ? `, ${dueToday} today` : ''}` : 'Nothing on the way',
    status: words ? { words, tone: 'late' } : null,
  }
}

/** Never reads an amount: More can be open with someone beside you. */
export function netWorthHubSummary(accounts: Account[] | null, balances: Balance[] | null, today: string): HubSummary {
  if (!accounts) return { description: 'What you own and owe', status: null }
  if (accounts.every((a) => isClosed(a, today))) return { description: 'Add what you own and owe', status: null }
  const outOfDate = balances ? staleBanner(accounts, balances, today)?.count : 0
  return {
    description: 'Amounts hidden here',
    status: outOfDate ? { words: `${outOfDate} out of date`, tone: 'outOfDate' } : null,
  }
}

function instanceParts(instances: Instance[]): string[] {
  const live = instances.filter((i) => i.state !== 'terminated')
  if (!live.length) return ['no instances']
  const up = live.filter((i) => i.state === 'running').length
  const starting = live.filter((i) => i.state === 'pending').length
  const stopping = live.filter((i) => isChanging(i.state)).length - starting
  return [`${up} of ${live.length} up`, starting && `${starting} starting`, stopping && `${stopping} stopping`].filter(
    (part) => typeof part === 'string',
  )
}

export function awsHubSummary(
  instances: Instance[] | null,
  apps: AmplifyApp[] | null,
  cost: CostSnapshot | null,
): HubSummary {
  const problems = awsProblems(instances, apps)
  const parts = instances ? instanceParts(instances) : []
  const deploying = (apps ?? []).map(latestJob).filter(isDeploying).length
  if (deploying) parts.push(`${deploying} deploying`)
  else if (apps?.length && !problems.some((p) => p.kind === 'deploy')) parts.push('deploys OK')
  if (cost?.asOf) parts.push(`${money(sumDays(periodDays(cost, 'month')), cost.currency)} so far`)
  const text = parts.join(', ')
  return {
    description: text ? text[0].toUpperCase() + text.slice(1) : 'Instances, apps and costs',
    status: problems.length ? { words: awsWords(problems), tone: 'late' } : null,
  }
}

export const pushRowLabel = (state: PushState | null) =>
  state === 'on' ? 'Push on' : state === 'off' || state === 'blocked' ? 'Push off' : 'Settings'
