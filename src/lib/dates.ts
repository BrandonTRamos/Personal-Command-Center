const MS_PER_DAY = 86_400_000
const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const DAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTH_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]
const p2 = (n: number) => (n < 10 ? '0' + n : '' + n)

export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
export const toISODate = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`

/** Whether `s` is a real calendar day written `YYYY-MM-DD` (not Feb 30, month 13 or another shape). */
export const isISODate = (s: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  !Number.isNaN(Date.parse(s)) &&
  new Date(s + 'T12:00:00Z').toISOString().slice(0, 10) === s

export const fromISODate = (s: string) => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10))

/** Calendar-day index independent of local daylight saving transitions. */
export const dayNumber = (date: string) =>
  Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) / MS_PER_DAY

export const dayDiff = (from: Date, to: Date) =>
  (Date.UTC(to.getFullYear(), to.getMonth(), to.getDate()) -
    Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())) /
  MS_PER_DAY

export const startOfWeek = (d: Date) => addDays(startOfDay(d), -((d.getDay() + 6) % 7))

export function greeting(now: Date): string {
  const h = now.getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

export const clockTime = (d: Date) => {
  const h = d.getHours()
  return `${h % 12 || 12}:${p2(d.getMinutes())} ${h < 12 ? 'AM' : 'PM'}`
}
export const weekdayShort = (d: Date) => DAY_SHORT[d.getDay()]
export const weekdayLong = (d: Date) => DAY_LONG[d.getDay()]
export const monthDay = (d: Date) => `${MONTH_SHORT[d.getMonth()]} ${d.getDate()}`
export const monthLong = (d: Date) => MONTH_LONG[d.getMonth()]
export const headerDate = (d: Date) => `${DAY_SHORT[d.getDay()]}, ${MONTH_SHORT[d.getMonth()]} ${d.getDate()}`
export const fullDate = (d: Date) => `${DAY_LONG[d.getDay()]}, ${MONTH_LONG[d.getMonth()]} ${d.getDate()}`
export const longDayTitle = (d: Date) => `${DAY_LONG[d.getDay()]}, ${MONTH_SHORT[d.getMonth()]} ${d.getDate()}`

const formatShortOrYear = (d: Date, sameYear: boolean) =>
  sameYear ? monthDay(d) : `${MONTH_SHORT[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`

export const shortDay = (date: string, today: string) =>
  formatShortOrYear(fromISODate(date), date.slice(0, 4) === today.slice(0, 4))

/** House dates can also come from older imported rows. Keep the original invalid-date fallback. */
export function houseDate(date: string, today?: string) {
  const day = new Date(date + 'T12:00:00')
  return Number.isNaN(day.getTime()) ? 'Invalid Date' : formatShortOrYear(day, date.slice(0, 4) === today?.slice(0, 4))
}

export function weekRange(start: Date): string {
  const end = addDays(start, 6)
  const endPart = start.getMonth() === end.getMonth() ? String(end.getDate()) : monthDay(end)
  return `${monthDay(start)} – ${endPart}, ${end.getFullYear()}`
}

/** The same day `months` earlier, clamped to the end of a shorter month (3 months before May 31 is Feb 28). */
export function monthsBefore(date: string, months: number): string {
  const total = +date.slice(0, 4) * 12 + (+date.slice(5, 7) - 1) - months
  const year = Math.floor(total / 12)
  const month = (total % 12) + 1
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return `${year}-${p2(month)}-${p2(Math.min(+date.slice(8, 10), last))}`
}
