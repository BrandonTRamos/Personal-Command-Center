// What the House screen says about the checklist as a whole: its header line and the hero's seasonal rhythm.
// Pure: no DOM or AWS imports, so it stays testable.
import type { MaintenanceGroup, maintenanceSections } from './maintenance'
import { appointmentLabel } from './booking'

type Sections = ReturnType<typeof maintenanceSections>

const jobs = (n: number) => `${n} active ${n === 1 ? 'job' : 'jobs'}`

/** The header's live line: "27 active jobs · 4 need dates", or what to fix first, else "All scheduled". */
export function houseSummary(groups: MaintenanceGroup[], sections: Sections): string {
  if (!groups.length) return '27-job home maintenance checklist'
  const active = groups.filter(g => !g.archived).length
  const needs = sections.needsScheduling.length
  const overdue = sections.overdue.length
  const dueToday = sections.today.length
  const status = needs ? `${needs} ${needs === 1 ? 'needs a date' : 'need dates'}`
    : overdue ? `${overdue} overdue`
      : dueToday ? `${dueToday} due today`
        : 'All scheduled'
  return `${jobs(active)} · ${status}`
}

export type SeasonalRhythm = {
  /** "Spring rhythm" or "Fall rhythm", else "Schedule coverage" when no active job belongs to this season. */
  label: string
  done: number
  total: number
  /** Whole number 0 to 100. */
  percent: number
}

const percentOf = (done: number, total: number) => Math.round((done / total) * 100)

/**
 * How far along this season's Spring or Fall jobs are. March to August is Spring's cycle, counting work done from
 * Jan 1 (an early completion up to SEASON_LEAD_DAYS before its April 1 Anchor counts toward it) to Aug 31.
 * September to February is Fall's, counting from Jul 1 to the end of the next February. With no active job of
 * the season it falls back to how many active jobs have a date; null with no active jobs at all.
 */
export function seasonalRhythm(groups: MaintenanceGroup[], today: string): SeasonalRhythm | null {
  const year = Number(today.slice(0, 4))
  const month = Number(today.slice(5, 7))
  const isSpring = month >= 3 && month <= 8
  const fallYear = month <= 2 ? year - 1 : year
  const season = isSpring ? 'Spring' : 'Fall'
  // String comparison, so Feb 29 works as an upper bound in any year.
  const [start, end] = isSpring ? [`${year}-01-01`, `${year}-08-31`] : [`${fallYear}-07-01`, `${fallYear + 1}-02-29`]
  const active = groups.filter(g => !g.archived)
  const seasonal = active.filter(g => (g.current ?? g.root).maintenanceFrequency === season)
  if (seasonal.length) {
    const done = seasonal.filter(g => g.history.some(h => !!h.doneAt && h.doneAt >= start && h.doneAt <= end)).length
    return { label: `${season} rhythm`, done, total: seasonal.length, percent: percentOf(done, seasonal.length) }
  }
  if (!active.length) return null
  const scheduled = active.filter(g => !!g.current?.due || g.pending).length
  return { label: 'Schedule coverage', done: scheduled, total: active.length, percent: percentOf(scheduled, active.length) }
}

/** The Upcoming hero's headline and the line under it: what needs attention, else when the next job is. */
export function houseHero(groups: MaintenanceGroup[], sections: Sections, today: string): { headline: string; detail: string } {
  const active = jobs(groups.filter(g => !g.archived).length)
  const overdue = sections.overdue.length
  const dueToday = sections.today.length
  const due = overdue + dueToday
  if (due) return {
    headline: `${due} ${due === 1 ? 'job needs' : 'jobs need'} attention`,
    detail: [overdue && `${overdue} overdue`, dueToday && `${dueToday} due today`, 'Also in Today and Tasks'].filter(Boolean).join(' · '),
  }
  const next = sections.coming[0]?.current
  if (next) return { headline: 'Your next jobs are lined up.', detail: `${active} · Next up ${appointmentLabel({ due: next.due }, today)}` }
  return { headline: sections.needsScheduling.length ? 'Start with a first date.' : 'Your home, on your schedule.', detail: active }
}
