// Net worth over time: the chart's periods and points, the change line, and the chart's geometry and readout.
// Pure (no DOM or AWS imports), next to the rules in netWorth.ts; the spec is .scratch/net-worth-tracker/spec.md.
import type { Account, Balance } from '../data/types'
import { fromISODate, isISODate } from './dates'
import { HIDDEN_AMOUNT, shownMoney } from './hideAmounts'
import { netWorthOn } from './netWorth'

export type Period = '3m' | '1y' | 'all'
/** The period switch, in order; the page opens on a year. `shortLabel` is shown beside the figure, `label` read out. */
export const PERIODS: readonly { id: Period; label: string; shortLabel: string }[] = [
  { id: '3m', label: '3 months', shortLabel: '3M' },
  { id: '1y', label: '1 year', shortLabel: '1Y' },
  { id: 'all', label: 'All', shortLabel: 'All' },
]
export const DEFAULT_PERIOD: Period = '1y'

export type ChartPoint = { date: string; netWorth: number }

/** The same day `months` earlier, clamped to the end of a shorter month (3 months before May 31 is Feb 28). */
function monthsBefore(date: string, months: number): string {
  const [y, m, d] = date.split('-').map(Number)
  const total = y * 12 + (m - 1) - months
  const year = Math.floor(total / 12)
  const month = (total % 12) + 1
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return `${year}-${String(month).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`
}

/** When a period nominally starts: 3 months or a year before today; "All" has no start of its own. */
export function periodStart(period: Exclude<Period, 'all'>, today: string): string {
  return monthsBefore(today, period === '3m' ? 3 : 12)
}

/**
 * The earliest day history can begin: the first Balance on or before `today` (never before anything is known), raised
 * to `startDate` when set. Undefined when there are no Balances on or before `today` for any known Account.
 * Balances recorded earlier than `startDate` still carry forward into `startDate` and later via `netWorthOn`.
 */
export function historyStart(accounts: Account[], balances: Balance[], today: string, startDate?: string | null): string | undefined {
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
  const dates = balances.filter((b) => ids.has(b.accountId) && b.date <= today).map((b) => b.date)
  // Before the first Balance nothing is known (and never before a configured start date), so no period starts earlier.
  const floor = historyStart(accounts, balances, today, startDate)
  const first = floor && floor < today ? floor : today
  const start = period === 'all' ? first : [periodStart(period, today), first].sort()[1]
  // A closing day is a point too, so the line drops on it rather than sloping down from the Balance before.
  const closings = accounts.flatMap((a) => (a.closedOn && a.closedOn <= today ? [a.closedOn] : []))
  const days = new Set([start, today, ...[...dates, ...closings].filter((d) => d > start)])
  return [...days].sort().map((date) => ({ date, netWorth: netWorthOn(accounts, balances, date).netWorth }))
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

const fShort = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })
const fYear = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
const fPercent = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1 })

/** "Nov 1", or "Nov 26, 2025" when it isn't this year. */
export const chartDay = (date: string, today: string) => (date.slice(0, 4) === today.slice(0, 4) ? fShort : fYear).format(fromISODate(date))

/**
 * "Up $12,400 (1.5%) since Oct 26", "Down $4,000 since Oct 26" (no percentage from zero or less), "No change since …".
 * With amounts hidden the amount is dots: "Up •••• (1.5%) since Oct 26".
 */
export function changeLine(change: NetWorthChange | null, today: string, hidden = false): string {
  if (!change) return ''
  const since = `since ${chartDay(change.since, today)}`
  if (change.amount === 0) return `No change ${since}`
  const percent = change.percent === null ? '' : ` (${fPercent.format(Math.abs(change.percent))})`
  return `${change.amount > 0 ? 'Up' : 'Down'} ${shownMoney(Math.abs(change.amount), hidden)}${percent} ${since}`
}

export type ChangeDirection = 'up' | 'down' | 'flat'
export type HeroChange = {
  direction: ChangeDirection
  /** One short line under the figure: "▲ $12,400 (+2.5%) · since Dec 1, 2025". */
  text: string
  /** The same in words for screen readers (`changeLine`). */
  ariaLabel: string
}

/**
 * The hero card's change line: an arrow, the amount, the signed percentage (none from zero or less) and the day the
 * chart starts; "No change · since …". With amounts hidden the amount is dots and the rest stays.
 */
export function heroChange(change: NetWorthChange | null, today: string, hidden = false): HeroChange | null {
  if (!change) return null
  const since = `since ${chartDay(change.since, today)}`
  const ariaLabel = changeLine(change, today, hidden)
  if (change.amount === 0) return { direction: 'flat', text: `No change · ${since}`, ariaLabel }
  const up = change.amount > 0
  const percent = change.percent === null ? '' : ` (${up ? '+' : '-'}${fPercent.format(Math.abs(change.percent))})`
  return { direction: up ? 'up' : 'down', text: `${up ? '▲' : '▼'} ${shownMoney(Math.abs(change.amount), hidden)}${percent} · ${since}`, ariaLabel }
}

export type ChartGeometry = {
  /** Each point placed in a box `width` by `height`, y down from the top. */
  points: Array<ChartPoint & { x: number; y: number }>
  /** Round amounts for the gridlines, bottom to top, the lowest and highest at the box's edges. */
  ticks: Array<{ value: number; y: number; label: string }>
}

const dayNumber = (date: string) => Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) / 86_400_000

/** A round gridline step (1, 2, 2.5 or 5 times a power of ten) giving about three gaps over `span`. */
function niceStep(span: number): number {
  const rough = span / 3
  const power = 10 ** Math.floor(Math.log10(rough))
  return power * ([1, 2, 2.5, 5, 10].find((m) => m * power >= rough) ?? 10)
}

/**
 * Where the points and gridlines go: x by date (so gaps in time show), y between round amounts covering the line. With
 * amounts hidden the gridlines stay where they are but their labels are dots.
 */
export function chartGeometry(points: ChartPoint[], { width, height }: { width: number; height: number }, { hidden = false } = {}): ChartGeometry {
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
  const bottom = Math.floor(low / step) * step
  const top = Math.ceil(high / step) * step
  const yOf = (value: number) => height - ((value - bottom) / (top - bottom)) * height
  const first = points.length ? dayNumber(points[0].date) : 0
  const days = points.length ? dayNumber(points[points.length - 1].date) - first : 0
  const xOf = (date: string) => (days ? ((dayNumber(date) - first) / days) * width : width)
  const ticks: ChartGeometry['ticks'] = []
  for (let i = 0; bottom + i * step <= top + step / 1e6; i++) {
    const value = Math.round((bottom + i * step) * 100) / 100
    ticks.push({ value, y: yOf(value), label: hidden ? HIDDEN_AMOUNT : axisMoney(value) })
  }
  return { points: points.map((p) => ({ ...p, x: xOf(p.date), y: yOf(p.netWorth) })), ticks }
}

/** The index of the point nearest across to `x` (the readout follows a finger or the pointer). */
export function nearestPoint(geometry: ChartGeometry, x: number): number {
  let best = 0
  geometry.points.forEach((p, i) => {
    if (Math.abs(p.x - x) < Math.abs(geometry.points[best].x - x)) best = i
  })
  return best
}

const fCompact = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', minimumFractionDigits: 0, maximumFractionDigits: 2 })
/** A gridline's amount, shortened: "$812.4K", "$1.25M". */
export const axisMoney = (value: number) => fCompact.format(value)

const fWeekday = new Intl.DateTimeFormat('en-US', { weekday: 'short' })
/** The readout: "Tue, Nov 24 · $812,400" (the year when it isn't this year; dots for the amount while hidden). */
export const pointLabel = (point: ChartPoint, today: string, hidden = false) => `${fWeekday.format(fromISODate(point.date))}, ${chartDay(point.date, today)} · ${shownMoney(point.netWorth, hidden)}`
