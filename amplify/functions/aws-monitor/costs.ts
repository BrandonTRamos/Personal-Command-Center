// Cost Explorer data as the AWS page shows it, with no AWS imports so it can be tested (and shared with the app).
// Cost Explorer works in UTC dates, so everything here does too.

/** One day's cost (UTC date), in total and per service (Cost Explorer's SERVICE names). */
export type CostDay = { date: string; total: number; services: Record<string, number> }

/** Each Cost Explorer request costs $0.01; the Refresh button fetches again only after this long. */
export const COST_REFRESH_MINUTES = 15

const DAY_MS = 86_400_000

export const utcDay = (d: Date) => d.toISOString().slice(0, 10)
export const addUtcDays = (day: string, n: number) => utcDay(new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS))
export const monthStartOf = (day: string) => `${day.slice(0, 7)}-01`

export function nextMonthStart(day: string): string {
  const d = new Date(`${monthStartOf(day)}T00:00:00Z`)
  d.setUTCMonth(d.getUTCMonth() + 1)
  return utcDay(d)
}

/**
 * The days to fetch: enough for the last 7 days and this month so far, through today (Cost Explorer's end date is
 * exclusive). The forecast covers today to the end of the month.
 */
export function costWindow(now: Date) {
  const today = utcDay(now)
  const weekStart = addUtcDays(today, -7)
  const monthStart = monthStartOf(today)
  return {
    today,
    start: weekStart < monthStart ? weekStart : monthStart,
    end: addUtcDays(today, 1),
    forecastEnd: nextMonthStart(today),
  }
}

/** Amounts smaller than this (a hundredth of a cent) are dropped. */
const TINY = 0.0001

type ApiResult = {
  TimePeriod?: { Start?: string }
  Groups?: { Keys?: string[]; Metrics?: Record<string, { Amount?: string; Unit?: string }> }[]
}

/**
 * Daily totals from GetCostAndUsage (DAILY, grouped by SERVICE). Pages can repeat a day with more of its services,
 * so days are merged by date.
 */
export function toCostDays(results: ApiResult[]): CostDay[] {
  const days = new Map<string, Record<string, number>>()
  for (const r of results) {
    const date = r.TimePeriod?.Start
    if (!date) continue
    const services = days.get(date) ?? {}
    days.set(date, services)
    for (const g of r.Groups ?? []) {
      const name = g.Keys?.[0]
      const amount = Number(g.Metrics?.UnblendedCost?.Amount ?? 0)
      if (!name || !Number.isFinite(amount) || Math.abs(amount) < TINY) continue
      services[name] = round((services[name] ?? 0) + amount)
    }
  }
  return [...days.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, services]) => ({ date, services, total: round(Object.values(services).reduce((s, n) => s + n, 0)) }))
}

/** The currency the results are in (USD unless Cost Explorer says otherwise). */
export function currencyOf(results: ApiResult[]): string {
  for (const r of results) for (const g of r.Groups ?? []) {
    const unit = g.Metrics?.UnblendedCost?.Unit
    if (unit) return unit
  }
  return 'USD'
}

const round = (n: number) => Math.round(n * 1e6) / 1e6

/** Whether the Refresh button should fetch costs again (the last fetch is older than COST_REFRESH_MINUTES). */
export function costsDue(syncedAt: string | null | undefined, now: Date): boolean {
  if (!syncedAt) return true
  const at = Date.parse(syncedAt)
  return !Number.isFinite(at) || now.getTime() - at >= COST_REFRESH_MINUTES * 60_000
}

/** The month's expected total: what's been spent before today plus Cost Explorer's forecast from today on. */
export function monthForecast(days: CostDay[], today: string, rest: number): number {
  const start = monthStartOf(today)
  const spent = days.filter((d) => d.date >= start && d.date < today).reduce((s, d) => s + d.total, 0)
  return round(spent + rest)
}
