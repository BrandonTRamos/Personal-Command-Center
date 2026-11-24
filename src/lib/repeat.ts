// Repeating tasks. A rule is stored in the standard calendar format (RFC 5545 RRULE, as in Google Calendar) without
// DTSTART, e.g. "FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH". Only one occurrence of a task exists at a time: completing it
// creates the next (useTasks). No DOM or AWS imports, so the MCP endpoint uses it too.
import { Frequency, RRule, type Options, type Weekday } from 'rrule'

/** Fixed schedule ("every Monday"), or counted from when the last one was completed ("3 months after done"). */
export type RepeatFrom = 'due' | 'done'

/** A rule the user or an agent gave that can't be used; the message says why. */
export class RepeatError extends Error {}

const CODES = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'] as const
const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTH_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

const UNITS: Partial<Record<Frequency, string>> = {
  [Frequency.DAILY]: 'day',
  [Frequency.WEEKLY]: 'week',
  [Frequency.MONTHLY]: 'month',
  [Frequency.YEARLY]: 'year',
}

// ---------- Dates (date-only, as UTC midnight) ----------

const utc = (iso: string) => new Date(`${iso}T00:00:00Z`)
const isoOf = (d: Date) => d.toISOString().slice(0, 10)
const daysInMonth = (year: number, month0: number) => new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate()
/** 0 = Monday … 6 = Sunday, as in the rule format. */
const weekdayOf = (d: Date) => (d.getUTCDay() + 6) % 7

// ---------- Reading and writing rules ----------

type Parts = Partial<Options>
type Day = { weekday: number; n?: number }

const list = <T,>(v: T | T[] | null | undefined): T[] => (v === null || v === undefined ? [] : Array.isArray(v) ? v : [v])

function dayOf(v: Weekday | number | string): Day {
  if (typeof v === 'number') return { weekday: v }
  if (typeof v === 'string') return { weekday: CODES.indexOf(v as (typeof CODES)[number]) }
  return { weekday: v.weekday, n: v.n ?? undefined }
}

const days = (p: Parts) => list(p.byweekday as Weekday | Weekday[] | number | null).map(dayOf)

function parts(rule: string): Parts {
  try {
    return RRule.parseString(rule.replace(/^RRULE:/i, '').trim())
  } catch {
    throw new RepeatError(`“${rule}” isn't a valid repeat rule.`)
  }
}

// Parts are written in this order so the same rule always reads the same (presets are matched by text).
const ORDER: (keyof Options)[] = [
  'freq', 'interval', 'bymonth', 'byweekno', 'byyearday', 'bymonthday', 'byweekday', 'bysetpos', 'wkst', 'count', 'until',
]

function toRule(p: Parts): string {
  // Only the pattern is stored; the start comes from the task's due date.
  const ordered: Parts = {}
  for (const key of ORDER) {
    const value = p[key]
    const isDefault = key === 'interval' && value === 1
    if (value !== undefined && value !== null && !isDefault && !(Array.isArray(value) && value.length === 0)) {
      Object.assign(ordered, { [key]: value })
    }
  }
  return RRule.optionsToString(ordered).replace(/^RRULE:/, '')
}

const hasAny = (p: Parts, keys: (keyof Options)[]) => keys.some((k) => list(p[k] as unknown[] | null).length > 0)

function checkSupported(p: Parts) {
  if (p.freq === undefined || !UNITS[p.freq]) throw new RepeatError('Repeats must be daily, weekly, monthly or yearly.')
  if (hasAny(p, ['byhour', 'byminute', 'bysecond'])) throw new RepeatError('Tasks have dates only, not times of day.')
  if (p.interval !== undefined && (p.interval < 1 || p.interval > 999)) {
    throw new RepeatError('The interval must be between 1 and 999.')
  }
}

/** "Weekly" and the like, as the unit rrule's English parser wants after "every". */
const WORD_UNITS: Record<string, string> = { daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year', annually: 'year' }
const WORD_UNIT_START = new RegExp(`^(${Object.keys(WORD_UNITS).join('|')})\\b`, 'i')

/** Common wording rrule's English parser doesn't know ("weekly", "every other week", "every fortnight"), in words it does. */
function toRruleWording(text: string): string {
  return text
    .replace(WORD_UNIT_START, (_, word: string) => `every ${WORD_UNITS[word.toLowerCase()]}`)
    .replace(/^(every\s+fortnight|fortnightly)\b/i, 'every 2 weeks')
    .replace(/^every\s+other\s+(day|week|month|year)s?\b/i, (_, unit: string) => `every 2 ${unit.toLowerCase()}s`)
}

/** rrule's English parser returns null for some text it can't read and throws its own errors for the rest. */
function fromEnglish(text: string): Parts | null {
  try {
    return RRule.parseText(toRruleWording(text))
  } catch {
    return null
  }
}

/**
 * Turns what the user or an agent typed into a stored rule: either the rule format ("FREQ=MONTHLY;BYDAY=-1FR") or
 * English ("every 2 weeks on Monday and Thursday"). Throws RepeatError with a readable message.
 */
export function parseRule(input: string): string {
  const text = input.trim()
  if (!text) throw new RepeatError('Enter a rule.')
  const p = /FREQ=/i.test(text) ? parts(text) : fromEnglish(text)
  if (!p || p.freq === undefined) {
    throw new RepeatError(`Couldn't understand “${text}”. Try “every 2 weeks on Monday” or FREQ=MONTHLY;BYDAY=-1FR.`)
  }
  checkSupported(p)
  return toRule(p)
}

/** Day of month as rule parts. Days past the 28th land on the month's last day when a month is shorter. */
function monthDayParts(day: number): Parts {
  if (day < 29) return { bymonthday: [day] }
  return { bymonthday: Array.from({ length: day - 27 }, (_, i) => 28 + i), bysetpos: [-1] }
}

/**
 * Fills in what a fixed-schedule rule leaves to its start date ("every week" → "every week on Thursday"), taken from
 * the task's first due date. Without this the day would drift whenever an occurrence is moved or clamped.
 */
export function pinRule(rule: string, due: string): string {
  const p = parts(rule)
  const d = utc(due)
  if (p.freq === Frequency.WEEKLY && days(p).length === 0) {
    p.byweekday = [weekdayOf(d)]
  } else if (p.freq === Frequency.MONTHLY && !hasAny(p, ['byweekday', 'bymonthday', 'byyearday', 'bysetpos'])) {
    Object.assign(p, monthDayParts(d.getUTCDate()))
  } else if (
    p.freq === Frequency.YEARLY &&
    !hasAny(p, ['byweekday', 'bymonthday', 'byyearday', 'byweekno', 'bymonth', 'bysetpos'])
  ) {
    Object.assign(p, { bymonth: [d.getUTCMonth() + 1] }, monthDayParts(d.getUTCDate()))
  }
  return toRule(p)
}

// ---------- Occurrences ----------

/** The first date on or after `date` (`YYYY-MM-DD`) that the rule falls on, or null if it never does. */
export function firstOnOrAfter(rule: string, date: string): string | null {
  const p = parts(rule)
  const next = new RRule({ ...p, count: null, dtstart: utc(date) }).after(utc(date), true)
  return next ? isoOf(next) : null
}

/** The next few dates after `date`, for previews ("Next: Nov 2, Nov 5, Nov 16"). */
export function upcoming(rule: string, date: string, n: number): string[] {
  const p = parts(rule)
  const rr = new RRule({ ...p, dtstart: utc(date), count: Math.min(p.count ?? n, n) })
  return rr.all().map(isoOf)
}

/** "3 months after Aug 31" is Nov 30: months are added with the day clamped, rather than skipping short months. */
function addMonthsClamped(date: Date, months: number): Date {
  const first = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1))
  const day = Math.min(date.getUTCDate(), daysInMonth(first.getUTCFullYear(), first.getUTCMonth()))
  return new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), day))
}

const DAY_PARTS: (keyof Options)[] = ['byweekday', 'bymonthday', 'byyearday', 'byweekno', 'bymonth', 'bysetpos']

/** One day of the month as monthDayParts writes it: a plain day, or the 29th–31st falling back to the last day. */
function singleMonthDay(p: Parts): boolean {
  const monthDays = list(p.bymonthday)
  const setpos = list(p.bysetpos)
  if (!setpos.length) return monthDays.length === 1 && monthDays[0] > 0
  const max = Math.max(...monthDays)
  return (
    setpos.length === 1 && setpos[0] === -1 && max >= 29 && Math.min(...monthDays) === 28 && monthDays.length === max - 27
  )
}

/** `n` whole days after a UTC midnight (rule dates are UTC midnights; `addDays` in dates.ts is for local dates). */
const plusUtcDays = (date: Date, n: number) => new Date(date.getTime() + n * 86_400_000)

/** `n` intervals of each frequency "after completing" counts in; others (hours and smaller) have no plain interval. */
const STEP: Partial<Record<Frequency, (date: Date, n: number) => Date>> = {
  [Frequency.DAILY]: (d, n) => plusUtcDays(d, n),
  [Frequency.WEEKLY]: (d, n) => plusUtcDays(d, 7 * n),
  [Frequency.MONTHLY]: (d, n) => addMonthsClamped(d, n),
  [Frequency.YEARLY]: (d, n) => addMonthsClamped(d, 12 * n),
}

/**
 * The rule as a plain interval when the only day in it is a single one (one weekday on a weekly rule, one day of the
 * month on a monthly rule, one month and day on a yearly rule), which "after completing" ignores. Null for a pattern
 * (several days, a position like "last Friday", the last day), which keeps its meaning.
 */
function plainInterval(p: Parts): Parts | null {
  if (p.freq === undefined || !STEP[p.freq]) return null
  const plain: Parts = { ...p }
  for (const key of DAY_PARTS) delete plain[key]
  if (!hasAny(p, DAY_PARTS)) return plain
  if (hasAny(p, ['byyearday', 'byweekno'])) return null
  const ds = days(p)
  if (p.freq === Frequency.WEEKLY) {
    const only = ds.length === 1 && !ds[0].n && !hasAny(p, ['bymonthday', 'bymonth', 'bysetpos'])
    return only ? plain : null
  }
  if (p.freq === Frequency.MONTHLY) return !ds.length && !hasAny(p, ['bymonth']) && singleMonthDay(p) ? plain : null
  if (p.freq === Frequency.YEARLY) return !ds.length && list(p.bymonth).length === 1 && singleMonthDay(p) ? plain : null
  return null
}

export type NextOccurrenceOptions = { keepMissedDailyDates?: boolean }

/**
 * The occurrence after the current one, when it's completed (or skipped) on `today`. Null once the series is over
 * (its end date passed, or its count ran out). Also returns the rule to carry over, since a count counts down.
 *
 * Fixed schedules usually advance past both the due date and today. Completing an active daily task can keep
 * missed dates by advancing from the due date. Completion-based schedules count from today: a plain interval (a single
 * day in the rule is ignored, `plainInterval`) is today + the interval, months clamped; a pattern gives its next date
 * after the later of today and the due date, so an early completion never brings the same occurrence back. Skip and
 * Delete pass the later of today and the due date as `today` for completion-based schedules (`skipNext` in tasks.ts),
 * so they always move it later.
 */
export function nextOccurrence(
  rule: string,
  from: RepeatFrom,
  due: string | null,
  today: string,
  { keepMissedDailyDates = false }: NextOccurrenceOptions = {},
): { due: string; rule: string } | null {
  const p = parts(rule)
  const count = p.count ?? null
  if (count !== null && count <= 1) return null
  const base: Parts = { ...p, count: null }

  let next: Date | null
  if (from === 'done') {
    const step = p.freq === undefined ? undefined : STEP[p.freq]
    const plain = plainInterval(p)
    if (step && plain) {
      next = step(utc(today), plain.interval ?? 1)
      if (p.until && next > p.until) next = null
    } else {
      const after = due && due > today ? due : today
      next = new RRule({ ...base, dtstart: utc(after) }).after(utc(after), false)
    }
  } else {
    const anchor = due ?? today
    const keepMissed = keepMissedDailyDates && p.freq === Frequency.DAILY && (!p.until || today < isoOf(p.until))
    const after = keepMissed || anchor > today ? anchor : today
    next = new RRule({ ...base, dtstart: utc(anchor) }).after(utc(after), false)
  }
  if (!next) return null
  return { due: isoOf(next), rule: count === null ? rule : toRule({ ...p, count: count - 1 }) }
}

// ---------- Labels ----------

const ordinal = (n: number) => {
  const v = n % 100
  const suffix = v >= 11 && v <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'
  return `${n}${suffix}`
}

const POSITION: Record<number, string> = { 1: 'first', 2: 'second', 3: 'third', 4: 'fourth', 5: 'fifth', [-1]: 'last', [-2]: 'second-to-last' }
const position = (n: number) => POSITION[n] ?? (n > 0 ? ordinal(n) : `${ordinal(-n)}-to-last`)

const joined = (items: string[]) =>
  items.length <= 2 ? items.join(' and ') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`

const sameSet = (a: number[], b: number[]) => a.length === b.length && b.every((x) => a.includes(x))
const WEEKDAYS = [0, 1, 2, 3, 4]
const WEEKEND = [5, 6]

/** "weekday", "weekend day", "day", or "Mon or Thu": what a position like "last" picks among. */
function dayKind(ds: Day[]): string {
  const w = ds.map((d) => d.weekday)
  if (sameSet(w, WEEKDAYS)) return 'weekday'
  if (sameSet(w, WEEKEND)) return 'weekend day'
  if (w.length === 7) return 'day'
  return w.map((x) => DAY_SHORT[x]).join(' or ')
}

/** The "on …" part for monthly and yearly rules, or null if there isn't one. */
function onPart(p: Parts): string | null {
  const ds = days(p)
  const monthDays = list(p.bymonthday)
  const setpos = list(p.bysetpos)
  if (setpos.length && monthDays.length && !ds.length) {
    // Written by monthDayParts: the 29th/30th/31st, or the month's last day when shorter.
    const max = Math.max(...monthDays)
    if (setpos.length === 1 && setpos[0] === -1 && Math.min(...monthDays) === 28 && monthDays.length === max - 27) {
      return max === 31 ? 'the last day' : `the ${ordinal(max)}`
    }
    return null
  }
  if (setpos.length && ds.length) return `the ${joined(setpos.map(position))} ${dayKind(ds)}`
  if (monthDays.length) {
    return `the ${joined(monthDays.map((d) => (d === -1 ? 'last day' : d < 0 ? `${position(d)} day` : ordinal(d))))}`
  }
  if (ds.length && ds.every((d) => d.n)) return `the ${joined(ds.map((d) => `${position(d.n!)} ${DAY_SHORT[d.weekday]}`))}`
  if (ds.length) return joined(ds.map((d) => DAY_SHORT[d.weekday]))
  return null
}

/** "Every 2 weeks on Mon and Thu", "Every month on the last weekday", "Every 3 months after done". */
export function ruleLabel(rule: string, from: RepeatFrom = 'due'): string {
  let p: Parts
  try {
    p = parts(rule)
  } catch {
    return 'Repeats'
  }
  // A single day is ignored after completing, so the label leaves it out ("Every week after done").
  if (from === 'done') p = plainInterval(p) ?? p
  const unit = p.freq === undefined ? undefined : UNITS[p.freq]
  if (!unit) return 'Repeats'
  const interval = p.interval ?? 1
  let text = interval === 1 ? `Every ${unit}` : `Every ${interval} ${unit}s`
  const ds = days(p)
  const months = list(p.bymonth)

  if (hasAny(p, ['byyearday', 'byweekno'])) {
    // Rare shapes the app's editor doesn't make; the library's wording is fine for these.
    text = new RRule({ ...p, count: null, until: null }).toText()
    text = text[0].toUpperCase() + text.slice(1)
  } else if (p.freq === Frequency.DAILY || p.freq === Frequency.WEEKLY) {
    const plain = ds.filter((d) => !d.n).map((d) => d.weekday)
    if (interval === 1 && sameSet(plain, WEEKDAYS)) text = 'Every weekday'
    else if (interval === 1 && sameSet(plain, WEEKEND)) text = 'Every weekend day'
    else if (plain.length) text += ` on ${joined(plain.sort().map((x) => DAY_SHORT[x]))}`
  } else if (p.freq === Frequency.MONTHLY) {
    const on = onPart(p)
    if (on) text += ` on ${on}`
  } else {
    const monthDays = list(p.bymonthday)
    const on = onPart(p)
    if (interval === 1 && months.length === 1 && monthDays.length === 1 && monthDays[0] > 0 && !ds.length) {
      text = `Every year on ${MONTH_SHORT[months[0] - 1]} ${monthDays[0]}`
    } else {
      if (months.length) text += ` in ${joined(months.map((m) => MONTH_LONG[m - 1]))}`
      if (on) text += ` on ${on}`
    }
  }

  if (p.until) text += ` until ${MONTH_SHORT[p.until.getUTCMonth()]} ${p.until.getUTCDate()}, ${p.until.getUTCFullYear()}`
  if (p.count) text += ` · ${p.count} left`
  if (from === 'done') text += ' after done'
  return text
}

// ---------- The repeat editor's model (add-task and task sheets) ----------

export type PresetId = 'daily' | 'weekdays' | 'weekly' | 'biweekly' | 'monthDay' | 'monthNth' | 'monthLast' | 'yearly'

/** Common choices, worded for the task's due date. */
export function presetRule(id: PresetId, due: string): string {
  const d = utc(due)
  const code = CODES[weekdayOf(d)]
  const day = d.getUTCDate()
  const nth = day + 7 > daysInMonth(d.getUTCFullYear(), d.getUTCMonth()) ? -1 : Math.ceil(day / 7)
  switch (id) {
    case 'daily':
      return 'FREQ=DAILY'
    case 'weekdays':
      return 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR'
    case 'weekly':
      return `FREQ=WEEKLY;BYDAY=${code}`
    case 'biweekly':
      return `FREQ=WEEKLY;INTERVAL=2;BYDAY=${code}`
    case 'monthDay':
      return toRule({ freq: Frequency.MONTHLY, ...monthDayParts(day) })
    case 'monthNth':
      return `FREQ=MONTHLY;BYDAY=${nth}${code}`
    case 'monthLast':
      return 'FREQ=MONTHLY;BYMONTHDAY=-1'
    case 'yearly':
      return toRule({ freq: Frequency.YEARLY, bymonth: [d.getUTCMonth() + 1], ...monthDayParts(day) })
  }
}

export const PRESET_IDS: PresetId[] = ['daily', 'weekdays', 'weekly', 'biweekly', 'monthDay', 'monthNth', 'monthLast', 'yearly']

export type Freq = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY'

/** What the custom editor shows: every N units, on which days, and when it ends. */
export type CustomRule = {
  freq: Freq
  interval: number
  /** Weekly: 0 = Monday … 6 = Sunday. */
  weekdays: number[]
  /** Monthly and yearly: specific days of the month, or "the third Tuesday" style. */
  monthMode: 'days' | 'nth'
  /** "1, 15, last" */
  monthDays: string
  /** 1–5, -1 (last) or -2 (second-to-last). */
  nth: number
  /** A weekday code, or any day / weekday / weekend day. */
  nthKind: (typeof CODES)[number] | 'day' | 'weekday' | 'weekend'
  /** Yearly: 1–12. */
  months: number[]
  end: 'never' | 'until' | 'count'
  /** `YYYY-MM-DD` */
  until: string
  /** Occurrences in total, counting the first. */
  count: number
}

export type RepeatState = {
  choice: 'never' | PresetId | 'custom'
  from: RepeatFrom
  custom: CustomRule
  /** A typed rule (English or the rule format). When set, it's used instead of the custom controls. */
  typed: string
}

export function customDefaults(due: string): CustomRule {
  const d = utc(due)
  const day = d.getUTCDate()
  return {
    freq: 'WEEKLY',
    interval: 1,
    weekdays: [weekdayOf(d)],
    monthMode: 'days',
    monthDays: String(day),
    nth: day + 7 > daysInMonth(d.getUTCFullYear(), d.getUTCMonth()) ? -1 : Math.ceil(day / 7),
    nthKind: CODES[weekdayOf(d)],
    months: [d.getUTCMonth() + 1],
    end: 'never',
    until: '',
    count: 10,
  }
}

function parseMonthDays(text: string): number[] {
  const out: number[] = []
  for (const token of text.split(/[\s,]+/).filter(Boolean)) {
    const t = token.toLowerCase()
    const n = t === 'last' ? -1 : Number(t.replace(/(st|nd|rd|th)$/, ''))
    if (!Number.isInteger(n) || n === 0 || n < -31 || n > 31) {
      throw new RepeatError(`“${token}” isn't a day of the month. Use numbers like 1, 15 or “last”.`)
    }
    if (!out.includes(n)) out.push(n)
  }
  if (!out.length) throw new RepeatError('Enter at least one day of the month.')
  return out
}

export function customToRule(c: CustomRule): string {
  const p: Parts = { freq: Frequency[c.freq], interval: Math.max(1, Math.floor(c.interval) || 1) }
  if (c.freq === 'WEEKLY') {
    if (!c.weekdays.length) throw new RepeatError('Pick at least one day of the week.')
    p.byweekday = [...c.weekdays].sort()
  }
  if (c.freq === 'MONTHLY' || c.freq === 'YEARLY') {
    if (c.freq === 'YEARLY') {
      if (!c.months.length) throw new RepeatError('Pick at least one month.')
      p.bymonth = [...c.months].sort((a, b) => a - b)
    }
    if (c.monthMode === 'days') {
      const md = parseMonthDays(c.monthDays)
      Object.assign(p, md.length === 1 && md[0] >= 29 ? monthDayParts(md[0]) : { bymonthday: md })
    } else if (c.nthKind === 'day') {
      p.bymonthday = [c.nth]
    } else if (c.nthKind === 'weekday' || c.nthKind === 'weekend') {
      p.byweekday = c.nthKind === 'weekday' ? WEEKDAYS : WEEKEND
      p.bysetpos = [c.nth]
    } else {
      p.byweekday = [RRule[c.nthKind].nth(c.nth)]
    }
  }
  if (c.end === 'until') {
    if (!c.until) throw new RepeatError('Pick the end date.')
    p.until = utc(c.until)
  }
  if (c.end === 'count') {
    if (!(c.count >= 1)) throw new RepeatError('Enter how many times.')
    p.count = Math.floor(c.count)
  }
  return toRule(p)
}

/** The custom editor's controls for a rule, or null if the controls can't show it (it's then shown as text). */
export function ruleToCustom(rule: string, due: string): CustomRule | null {
  let p: Parts
  try {
    p = parts(rule)
  } catch {
    return null
  }
  const freq = (['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'] as const).find((f) => Frequency[f] === p.freq)
  if (!freq || hasAny(p, ['byyearday', 'byweekno', 'byhour', 'byminute', 'bysecond'])) return null
  const c: CustomRule = { ...customDefaults(due), freq, interval: p.interval ?? 1 }
  const ds = days(p)
  const monthDays = list(p.bymonthday)
  const setpos = list(p.bysetpos)
  const months = list(p.bymonth)

  if (freq === 'DAILY' && (ds.length || monthDays.length || months.length || setpos.length)) return null
  if (freq === 'WEEKLY') {
    if (!ds.length || ds.some((d) => d.n) || monthDays.length || months.length || setpos.length) return null
    c.weekdays = ds.map((d) => d.weekday)
  }
  if (freq === 'MONTHLY' || freq === 'YEARLY') {
    if (freq === 'YEARLY') {
      if (!months.length) return null
      c.months = months
    } else if (months.length) {
      return null
    }
    const clamp = setpos.length === 1 && setpos[0] === -1 && !ds.length && Math.min(...monthDays) === 28
    if (clamp && monthDays.length === Math.max(...monthDays) - 27) {
      c.monthMode = 'days'
      c.monthDays = String(Math.max(...monthDays))
    } else if (monthDays.length && !ds.length && !setpos.length) {
      c.monthMode = 'days'
      c.monthDays = monthDays.map((d) => (d === -1 ? 'last' : String(d))).join(', ')
    } else if (ds.length === 1 && ds[0].n && !setpos.length && !monthDays.length) {
      c.monthMode = 'nth'
      c.nth = ds[0].n
      c.nthKind = CODES[ds[0].weekday]
    } else if (setpos.length === 1 && ds.length && !ds.some((d) => d.n) && !monthDays.length) {
      const w = ds.map((d) => d.weekday)
      const kind = sameSet(w, WEEKDAYS) ? 'weekday' : sameSet(w, WEEKEND) ? 'weekend' : null
      if (!kind) return null
      c.monthMode = 'nth'
      c.nth = setpos[0]
      c.nthKind = kind
    } else {
      return null
    }
  }
  if (p.until) {
    c.end = 'until'
    c.until = isoOf(p.until)
  } else if (p.count) {
    c.end = 'count'
    c.count = p.count
  }
  return c
}

/** The editor state for an existing rule: a preset if it is one, else the custom controls, else the rule as text. */
export function stateFor(rule: string | null | undefined, from: RepeatFrom | null | undefined, due: string): RepeatState {
  const base: RepeatState = { choice: 'never', from: from ?? 'due', custom: customDefaults(due), typed: '' }
  if (!rule) return base
  const preset = PRESET_IDS.find((id) => presetRule(id, due) === rule)
  if (preset) return { ...base, choice: preset }
  const custom = ruleToCustom(rule, due)
  return custom ? { ...base, choice: 'custom', custom } : { ...base, choice: 'custom', typed: rule }
}

/**
 * The rule to save, or null for no repeat. `due` is the task's due date (today when it has none). Throws RepeatError
 * for an unusable rule, including one that never happens.
 */
export function resolveRepeat(s: RepeatState, due: string): { rule: string; from: RepeatFrom } | null {
  if (s.choice === 'never') return null
  let rule =
    s.choice === 'custom' ? (s.typed.trim() ? parseRule(s.typed) : customToRule(s.custom)) : presetRule(s.choice, due)
  if (s.from === 'due') rule = pinRule(rule, due)
  if (!firstOnOrAfter(rule, due)) throw new RepeatError('This rule never happens (or has already ended).')
  return { rule, from: s.from }
}

/** resolveRepeat without throwing: the rule to save (null for none), or why it can't be used. */
export function checkRepeat(
  s: RepeatState,
  due: string,
): { ok: true; value: { rule: string; from: RepeatFrom } | null } | { ok: false; error: string } {
  try {
    return { ok: true, value: resolveRepeat(s, due) }
  } catch (err) {
    return { ok: false, error: err instanceof RepeatError ? err.message : 'This rule can’t be used.' }
  }
}
