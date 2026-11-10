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

/** The cost allocation tag that says which project a resource belongs to (activated in Billing). */
export const PROJECT_TAG = 'project'

/** One project's daily costs. `project` is the tag's value; '' means charges with no project tag (Unallocated). */
export type ProjectCosts = { project: string; days: CostDay[] }

type ApiResult = {
  TimePeriod?: { Start?: string }
  Groups?: { Keys?: string[]; Metrics?: Record<string, { Amount?: string; Unit?: string }> }[]
}

/**
 * The project in a TAG group key: Cost Explorer writes "project$command-center", and "project$" for charges without
 * the tag. Null when the key isn't a tag key at all.
 */
export function projectOfKey(key: string | undefined): string | null {
  if (key === undefined) return null
  const i = key.indexOf('$')
  return i < 0 ? null : key.slice(i + 1)
}

/**
 * Daily costs from GetCostAndUsage (DAILY, grouped by SERVICE and then by the project tag): per project, and for the
 * whole account as the sum of the projects, so the two always agree. Pages can repeat a day with more of its groups,
 * so days are merged by date. Credits (negative amounts) are kept; only amounts that round to zero are dropped.
 * `projects` is null when a group has no tag key (results from a request not grouped by project).
 */
export function toCostBreakdown(results: ApiResult[]): { days: CostDay[]; projects: ProjectCosts[] | null } {
  const dates = new Set<string>()
  const byProject = new Map<string, Map<string, Record<string, number>>>()
  let tagged = true
  for (const r of results) {
    const date = r.TimePeriod?.Start
    if (!date) continue
    dates.add(date)
    for (const g of r.Groups ?? []) {
      const service = g.Keys?.[0]
      const amount = Number(g.Metrics?.UnblendedCost?.Amount ?? 0)
      if (!service || !Number.isFinite(amount)) continue
      const project = projectOfKey(g.Keys?.[1])
      if (project === null) tagged = false
      const days = byProject.get(project ?? '') ?? new Map<string, Record<string, number>>()
      byProject.set(project ?? '', days)
      const services = days.get(date) ?? {}
      days.set(date, services)
      services[service] = round((services[service] ?? 0) + amount)
    }
  }
  const projects = [...byProject.entries()]
    .map(([project, days]) => ({ project, days: toDays(days) }))
    .filter((p) => p.days.length > 0)
    .sort((a, b) => a.project.localeCompare(b.project))
  // Days with no charges at all still count (as zero) for the account.
  const account = mergeProjectDays(projects)
  const known = new Set(account.map((d) => d.date))
  for (const date of dates) if (!known.has(date)) account.push({ date, total: 0, services: {} })
  account.sort((a, b) => a.date.localeCompare(b.date))
  return { days: account, projects: tagged ? projects : null }
}

/** Daily totals grouped by SERVICE only (no project). */
export function toCostDays(results: ApiResult[]): CostDay[] {
  return toCostBreakdown(results).days
}

/** Each project's days added up per day and service: the whole account. */
export function mergeProjectDays(projects: ProjectCosts[]): CostDay[] {
  const merged = new Map<string, Record<string, number>>()
  for (const p of projects) for (const d of p.days) {
    const services = merged.get(d.date) ?? {}
    merged.set(d.date, services)
    for (const [name, amount] of Object.entries(d.services)) services[name] = round((services[name] ?? 0) + amount)
  }
  return toDays(merged, true)
}

/** Dates to CostDays (sorted), leaving out services that came to zero (and, unless `keepEmpty`, days with none). */
function toDays(byDate: Map<string, Record<string, number>>, keepEmpty = false): CostDay[] {
  const out: CostDay[] = []
  for (const [date, all] of byDate) {
    const services = Object.fromEntries(Object.entries(all).filter(([, n]) => n !== 0))
    if (!keepEmpty && Object.keys(services).length === 0) continue
    out.push({ date, services, total: round(Object.values(services).reduce((s, n) => s + n, 0)) })
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

/** The currency the results are in (USD unless Cost Explorer says otherwise). */
export function currencyOf(results: ApiResult[]): string {
  for (const r of results) for (const g of r.Groups ?? []) {
    const unit = g.Metrics?.UnblendedCost?.Unit
    if (unit) return unit
  }
  return 'USD'
}

/** To a millionth of a dollar; -0 becomes 0. */
const round = (n: number) => Math.round(n * 1e6) / 1e6 + 0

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
