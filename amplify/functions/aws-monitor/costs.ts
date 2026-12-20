export type CostDay = { date: string; total: number; services: Record<string, number> }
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

export const PROJECT_TAG = 'project'
export type ProjectCosts = { project: string; days: CostDay[] }
type ApiResult = {
  TimePeriod?: { Start?: string }
  Groups?: { Keys?: string[]; Metrics?: Record<string, { Amount?: string; Unit?: string }> }[]
}

export function projectOfKey(key: string | undefined): string | null {
  if (key === undefined) return null
  const i = key.indexOf('$')
  return i < 0 ? null : key.slice(i + 1)
}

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
  const account = mergeProjectDays(projects)
  const known = new Set(account.map((d) => d.date))
  for (const date of dates) if (!known.has(date)) account.push({ date, total: 0, services: {} })
  account.sort((a, b) => a.date.localeCompare(b.date))
  return { days: account, projects: tagged ? projects : null }
}

export function mergeProjectDays(projects: ProjectCosts[]): CostDay[] {
  const merged = new Map<string, Record<string, number>>()
  for (const p of projects)
    for (const d of p.days) {
      const services = merged.get(d.date) ?? {}
      merged.set(d.date, services)
      for (const [name, amount] of Object.entries(d.services)) services[name] = round((services[name] ?? 0) + amount)
    }
  return toDays(merged, true)
}

function toDays(byDate: Map<string, Record<string, number>>, keepEmpty = false): CostDay[] {
  const out: CostDay[] = []
  for (const [date, all] of byDate) {
    const services = Object.fromEntries(Object.entries(all).filter(([, n]) => n !== 0))
    if (!keepEmpty && Object.keys(services).length === 0) continue
    out.push({ date, services, total: round(Object.values(services).reduce((s, n) => s + n, 0)) })
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

export function currencyOf(results: ApiResult[]): string {
  for (const r of results)
    for (const g of r.Groups ?? []) {
      const unit = g.Metrics?.UnblendedCost?.Unit
      if (unit) return unit
    }
  return 'USD'
}

const round = (n: number) => Math.round(n * 1e6) / 1e6 + 0

export function costsDue(syncedAt: string | null | undefined, now: Date): boolean {
  if (!syncedAt) return true
  const at = Date.parse(syncedAt)
  return !Number.isFinite(at) || now.getTime() - at >= COST_REFRESH_MINUTES * 60_000
}

export function monthForecast(days: CostDay[], today: string, rest: number): number {
  const start = monthStartOf(today)
  return round(days.filter((d) => d.date >= start && d.date < today).reduce((s, d) => s + d.total, 0) + rest)
}
