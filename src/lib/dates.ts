const MS_PER_DAY = 86_400_000

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

export function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
}

/** Local `YYYY-MM-DD`, used as the date key for tasks and events. */
export function toISODate(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

/** Whether `s` is a real calendar day written `YYYY-MM-DD` (not Feb 30, month 13 or another shape). */
export const isISODate = (s: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s + 'T12:00:00Z').toISOString().slice(0, 10) === s

export function fromISODate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** Calendar-day index independent of local daylight saving transitions. */
export const dayNumber = (date: string) => Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) / MS_PER_DAY

/** Whole days from `from` to `to` (negative if `to` is earlier). */
export function dayDiff(from: Date, to: Date): number {
  return Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / MS_PER_DAY)
}

/** Monday of the week containing `d`. */
export function startOfWeek(d: Date): Date {
  const offset = (d.getDay() + 6) % 7
  return addDays(startOfDay(d), -offset)
}

export function greeting(now: Date): string {
  const h = now.getHours()
  if (h < 12) return 'Good morning'
  if (h < 18) return 'Good afternoon'
  return 'Good evening'
}

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', opts)

export const clockTime = fmt({ hour: 'numeric', minute: '2-digit' }).format
const fYear = fmt({ month: 'short', day: 'numeric', year: 'numeric' })
const fWeekdayShort = fmt({ weekday: 'short' })
const fWeekdayLong = fmt({ weekday: 'long' })
const fMonthDay = fmt({ month: 'short', day: 'numeric' })
const fMonthLong = fmt({ month: 'long' })
const fFull = fmt({ weekday: 'long', month: 'long', day: 'numeric' })
const fHeader = fmt({ weekday: 'short', month: 'short', day: 'numeric' })

export const weekdayShort = (d: Date) => fWeekdayShort.format(d)
export const weekdayLong = (d: Date) => fWeekdayLong.format(d)
export const monthDay = (d: Date) => fMonthDay.format(d)
/** Include the year for earlier or later years. */
export const shortDay = (date: string, today: string) =>
  (date.slice(0, 4) === today.slice(0, 4) ? fMonthDay : fYear).format(fromISODate(date))

/** House dates can also come from older imported rows. Keep the original invalid-date fallback. */
export function houseDate(date: string, today?: string) {
  const day = new Date(date + 'T12:00:00')
  return Number.isNaN(day.getTime()) ? 'Invalid Date' : (date.slice(0, 4) === today?.slice(0, 4) ? fMonthDay : fYear).format(day)
}

/** "November" */
export const monthLong = (d: Date) => fMonthLong.format(d)
/** "Tue, Oct 20" */
export const headerDate = (d: Date) => fHeader.format(d)
/** "Tuesday, October 20" */
export const fullDate = (d: Date) => fFull.format(d)
/** "Oct 19 – 25, 2026" for the week starting `start`. */
export function weekRange(start: Date): string {
  const end = addDays(start, 6)
  const endPart = start.getMonth() === end.getMonth() ? String(end.getDate()) : monthDay(end)
  return `${monthDay(start)} – ${endPart}, ${end.getFullYear()}`
}
/** "Tuesday, Oct 20" */
export const longDayTitle = (d: Date) => `${weekdayLong(d)}, ${monthDay(d)}`

/** The same day `months` earlier, clamped to the end of a shorter month (3 months before May 31 is Feb 28). */
export function monthsBefore(date: string, months: number): string {
  const [y, m, d] = date.split('-').map(Number)
  const total = y * 12 + (m - 1) - months
  const year = Math.floor(total / 12)
  const month = (total % 12) + 1
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return `${year}-${String(month).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`
}
