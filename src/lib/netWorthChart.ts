// Net worth over time: the chart's periods and points, the change line, and the chart's geometry and readout.
// Pure (no DOM or AWS imports), next to the rules in netWorth.ts; the spec is .scratch/net-worth-tracker/spec.md.
import type { Account, Balance } from '../data/types'
import { dayNumber, shortDay, weekdayShort, fromISODate, isISODate, monthsBefore } from './dates'
import { HIDDEN_AMOUNT, shownMoney } from './hideAmounts'
import { formatMoney, netWorthHistory } from './netWorth'

export type Period = '3m' | '1y' | 'all'
/** The period switch, in order; the page opens on a year. `shortLabel` is shown beside the figure, `label` read out. */
export const PERIODS: readonly { id: Period; label: string; shortLabel: string }[] = [
  { id: '3m', label: '3 months', shortLabel: '3M' },
  { id: '1y', label: '1 year', shortLabel: '1Y' },
  { id: 'all', label: 'All', shortLabel: 'All' },
]
export const DEFAULT_PERIOD: Period = '1y'

export type ChartPoint = { date: string; netWorth: number }

/** When a period nominally starts: 3 months or a year before today; "All" has no start of its own. */
export function periodStart(period: Exclude<Period, 'all'>, today: string): string {
  return monthsBefore(today, period === '3m' ? 3 : 12)
}

/**
 * The earliest day history can begin: the first Balance on or before `today` (never before anything is known), raised
 * to `startDate` when set. Undefined when there are no Balances on or before `today` for any known Account.
 * Balances recorded earlier than `startDate` still carry forward into `startDate` and later.
 */
export function historyStart(
  accounts: Account[],
  balances: Balance[],
  today: string,
  startDate?: string | null,
): string | undefined {
  const ids = new Set(accounts.map((a) => a.id))
  let first: string | undefined
  for (const b of balances) if (ids.has(b.accountId) && b.date <= today && (!first || b.date < first)) first = b.date
  if (!first) return undefined
  return startDate && isISODate(startDate) && startDate > first ? startDate : first
}

/**
 * The chart's points: the start of the period, each day in it on which a Balance was recorded or an Account was
 * Closed, and today, each with Net worth on that day (each Account at its latest Balance up to then). Joined by
 * straight lines. When `startDate` is set, no period starts before it (Balances recorded earlier still carry forward);
 * a `startDate` on or after `today` clamps to `today` (a single point).
 */
export function netWorthChart(
  accounts: Account[],
  balances: Balance[],
  period: Period,
  today: string,
  startDate?: string | null,
): ChartPoint[] {
  const ids = new Set(accounts.map((a) => a.id))
  let earliest: string | undefined
  const validDates: string[] = []
  for (const b of balances) {
    if (!ids.has(b.accountId) || b.date > today) continue
    validDates.push(b.date)
    if (!earliest || b.date < earliest) earliest = b.date
  }
  const floor = earliest && startDate && isISODate(startDate) && startDate > earliest ? startDate : earliest
  const first = floor && floor < today ? floor : today
  const nom = period === 'all' ? first : periodStart(period, today)
  const start = nom > first ? nom : first
  const days = new Set<string>([start, today])
  for (const d of validDates) if (d > start) days.add(d)
  // A closing day is a point too, so the line drops on it rather than sloping down from the Balance before.
  for (const a of accounts) if (a.closedOn && a.closedOn <= today && a.closedOn > start) days.add(a.closedOn)
  return netWorthHistory(accounts, balances, [...days])
}

export type NetWorthChange = {
  /** Net worth today minus Net worth at the start of the chart, in dollars. */
  amount: number
  /** That as a fraction of the starting figure; null when the start is zero or negative. */
  percent: number | null
  /** The day the chart starts. */
  since: string
}

/** How much Net worth changed over the chart's period; null with only today to compare. */
export function netWorthChange(points: ChartPoint[]): NetWorthChange | null {
  if (points.length < 2) return null
  const first = points[0]
  const last = points[points.length - 1]
  const amount = Math.round((last.netWorth - first.netWorth) * 100) / 100
  return { amount, percent: first.netWorth > 0 ? amount / first.netWorth : null, since: first.date }
}

const fPercent = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1 })

/** "Nov 1", or "Nov 26, 2025" when it isn't this year. */
export const chartDay = shortDay

/**
 * "Up $12,400 (1.5%) since Oct 26", "Down $4,000 since Oct 26" (no percentage from zero or less), "No change since …".
 * With amounts hidden the amount isn't read out: "Up, amount hidden (1.5%) since Oct 26".
 */
export function changeLine(change: NetWorthChange | null, today: string, hidden = false): string {
  if (!change) return ''
  const since = `since ${chartDay(change.since, today)}`
  if (change.amount === 0) return `No change ${since}`
  const percent = change.percent === null ? '' : ` (${fPercent.format(Math.abs(change.percent))})`
  const amount = hidden ? ', amount hidden' : ` ${formatMoney(Math.abs(change.amount))}`
  return `${change.amount > 0 ? 'Up' : 'Down'}${amount}${percent} ${since}`
}

export type ChangeDirection = 'up' | 'down' | 'flat'
export type HeroChange = {
  direction: ChangeDirection
  /** What changed, coloured by its direction: "Up $12,400 (2.5%)". */
  text: string
  /** When the chart starts, quieter, after it: "since Dec 1, 2025". */
  since: string
  /** The same in words for screen readers (`changeLine`). */
  ariaLabel: string
}

/**
 * The change line under the figure: Up or Down, the amount, the percentage (none from zero or less) and the day the
 * chart starts, or "No change since …". With amounts hidden the amount is dots and the rest stays.
 */
export function heroChange(change: NetWorthChange | null, today: string, hidden = false): HeroChange | null {
  if (!change) return null
  const since = `since ${chartDay(change.since, today)}`
  const ariaLabel = changeLine(change, today, hidden)
  if (change.amount === 0) return { direction: 'flat', text: 'No change', since, ariaLabel }
  const up = change.amount > 0
  const percent = change.percent === null ? '' : ` (${fPercent.format(Math.abs(change.percent))})`
  return {
    direction: up ? 'up' : 'down',
    text: `${up ? 'Up' : 'Down'} ${shownMoney(Math.abs(change.amount), hidden)}${percent}`,
    since,
    ariaLabel,
  }
}

export type ChartGeometry = {
  /** Each point placed in a box `width` by `height`, y down from the top. */
  points: Array<ChartPoint & { x: number; y: number }>
  /** Round amounts for the gridlines, bottom to top, at least two and all inside the box. */
  ticks: Array<{ value: number; y: number; label: string }>
}

/** A round gridline step (1, 2, 2.5 or 5 times a power of ten) giving about three gaps over `span`. */
function niceStep(span: number): number {
  const rough = span / 3
  const power = 10 ** Math.floor(Math.log10(rough))
  return power * ([1, 2, 2.5, 5, 10].find((m) => m * power >= rough) ?? 10)
}

/**
 * Where the points and gridlines go: x by date (so gaps in time show), y with a sixth of the line's own height free
 * above and below it. A step is at most two thirds of that height, so the room keeps at least two gridlines in the box.
 * With amounts hidden the gridlines stay where they are but their labels are dots.
 */
export function chartGeometry(
  points: ChartPoint[],
  { width, height }: { width: number; height: number },
  { hidden = false } = {},
): ChartGeometry {
  const values = points.map((p) => p.netWorth)
  let low = Math.min(...values, Infinity)
  let high = Math.max(...values, -Infinity)
  if (!Number.isFinite(low)) low = high = 0
  if (low === high) {
    // A flat line sits in the middle, with gridlines a little either side.
    const pad = Math.max(Math.abs(low) * 0.05, 100)
    low -= pad
    high += pad
  }
  const step = niceStep(high - low)
  const room = (high - low) / 6
  const bottom = low - room
  const top = high + room
  const yOf = (value: number) => Math.round(((top - value) / (top - bottom)) * height * 100) / 100
  const first = points.length ? dayNumber(points[0].date) : 0
  const days = points.length ? dayNumber(points[points.length - 1].date) - first : 0
  const xOf = (date: string) => (days ? ((dayNumber(date) - first) / days) * width : width)
  const ticks: ChartGeometry['ticks'] = []
  for (let i = Math.ceil(bottom / step); i * step <= top; i++) {
    const value = Math.round(i * step * 100) / 100
    ticks.push({ value, y: yOf(value), label: hidden ? HIDDEN_AMOUNT : axisMoney(value) })
  }
  return { points: points.map((p) => ({ ...p, x: xOf(p.date), y: yOf(p.netWorth) })), ticks }
}

/** The index of the point nearest across to `x` (the readout follows a finger or the pointer). */
export function nearestPoint(geometry: ChartGeometry, x: number): number {
  const pts = geometry.points
  if (pts.length <= 1 || x <= pts[0].x) return 0
  let lo = 0,
    hi = pts.length - 1
  if (x >= pts[hi].x) return hi
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1
    if (pts[mid].x <= x) lo = mid
    else hi = mid
  }
  return Math.abs(pts[hi].x - x) < Math.abs(pts[lo].x - x) ? hi : lo
}

const fCompact = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})
/** A gridline's amount, shortened: "$812.4K", "$1.25M". */
export const axisMoney = (value: number) => fCompact.format(value)

/** The readout: "Tue, Nov 24 · $812,400" (the year when it isn't this year; dots for the amount while hidden). */
export const pointLabel = (point: ChartPoint, today: string, hidden = false) =>
  `${weekdayShort(fromISODate(point.date))}, ${chartDay(point.date, today)} · ${shownMoney(point.netWorth, hidden)}`
