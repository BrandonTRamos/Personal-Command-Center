// RFC 5545 RRULE without DTSTART (no DOM/AWS imports so MCP uses it too).
import { Frequency, RRule, type Options, type Weekday } from 'rrule'

export type RepeatFrom = 'due' | 'done'
export class RepeatError extends Error {}

const CODES = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'] as const
const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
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
const UNITS: Partial<Record<Frequency, string>> = {
  [Frequency.DAILY]: 'day',
  [Frequency.WEEKLY]: 'week',
  [Frequency.MONTHLY]: 'month',
  [Frequency.YEARLY]: 'year',
}

const utc = (iso: string) => new Date(`${iso}T00:00:00Z`)
const isoOf = (d: Date) => d.toISOString().slice(0, 10)
const daysInMonth = (year: number, month0: number) => new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate()
const weekdayOf = (d: Date) => (d.getUTCDay() + 6) % 7 // 0 = Mon … 6 = Sun

type Parts = Partial<Options>
type Day = { weekday: number; n?: number }

const list = <T>(v: T | T[] | null | undefined): T[] =>
  v === null || v === undefined ? [] : Array.isArray(v) ? v : [v]
const dayOf = (v: Weekday | number | string): Day =>
  typeof v === 'number'
    ? { weekday: v }
    : typeof v === 'string'
      ? { weekday: CODES.indexOf(v as (typeof CODES)[number]) }
      : { weekday: v.weekday, n: v.n ?? undefined }
const days = (p: Parts) => list(p.byweekday as Weekday | Weekday[] | number | null).map(dayOf)

function parts(rule: string): Parts {
  try {
    return RRule.parseString(rule.replace(/^RRULE:/i, '').trim())
  } catch {
    throw new RepeatError(`“${rule}” isn't a valid repeat rule.`)
  }
}

// Fixed order so identical rules serialize identically for preset matching.
const ORDER: (keyof Options)[] = [
  'freq',
  'interval',
  'bymonth',
  'byweekno',
  'byyearday',
  'bymonthday',
  'byweekday',
  'bysetpos',
  'wkst',
  'count',
  'until',
]

function toRule(p: Parts): string {
  const ordered: Parts = {}
  for (const key of ORDER) {
    const value = p[key]
    if (
      value !== undefined &&
      value !== null &&
      !(key === 'interval' && value === 1) &&
      !(Array.isArray(value) && !value.length)
    ) {
      Object.assign(ordered, { [key]: value })
    }
  }
  return RRule.optionsToString(ordered).replace(/^RRULE:/, '')
}

const hasAny = (p: Parts, keys: (keyof Options)[]) => keys.some((k) => list(p[k] as unknown[] | null).length > 0)

function checkSupported(p: Parts) {
  if (p.freq === undefined || !UNITS[p.freq]) throw new RepeatError('Repeats must be daily, weekly, monthly or yearly.')
  if (hasAny(p, ['byhour', 'byminute', 'bysecond'])) throw new RepeatError('Tasks have dates only, not times of day.')
  if (p.interval !== undefined && (p.interval < 1 || p.interval > 999))
    throw new RepeatError('The interval must be between 1 and 999.')
}

const WORD_UNITS: Record<string, string> = {
  daily: 'day',
  weekly: 'week',
  monthly: 'month',
  yearly: 'year',
  annually: 'year',
}
const WORD_UNIT_START = new RegExp(`^(${Object.keys(WORD_UNITS).join('|')})\\b`, 'i')

const toRruleWording = (text: string) =>
  text
    .replace(WORD_UNIT_START, (_, word: string) => `every ${WORD_UNITS[word.toLowerCase()]}`)
    .replace(/^(every\s+fortnight|fortnightly)\b/i, 'every 2 weeks')
    .replace(/^every\s+other\s+(day|week|month|year)s?\b/i, (_, unit: string) => `every 2 ${unit.toLowerCase()}s`)

function fromEnglish(text: string): Parts | null {
  try {
    return RRule.parseText(toRruleWording(text))
  } catch {
    return null
  }
}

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

// Days past 28 clamp to the month's last day in shorter months.
const monthDayParts = (day: number): Parts =>
  day < 29 ? { bymonthday: [day] } : { bymonthday: Array.from({ length: day - 27 }, (_, i) => 28 + i), bysetpos: [-1] }

export function pinRule(rule: string, due: string): string {
  const p = parts(rule)
  const d = utc(due)
  if (p.freq === Frequency.WEEKLY && !days(p).length) p.byweekday = [weekdayOf(d)]
  else if (p.freq === Frequency.MONTHLY && !hasAny(p, ['byweekday', 'bymonthday', 'byyearday', 'bysetpos']))
    Object.assign(p, monthDayParts(d.getUTCDate()))
  else if (
    p.freq === Frequency.YEARLY &&
    !hasAny(p, ['byweekday', 'bymonthday', 'byyearday', 'byweekno', 'bymonth', 'bysetpos'])
  ) {
    Object.assign(p, { bymonth: [d.getUTCMonth() + 1] }, monthDayParts(d.getUTCDate()))
  }
  return toRule(p)
}

export function firstOnOrAfter(rule: string, date: string): string | null {
  const next = new RRule({ ...parts(rule), count: null, dtstart: utc(date) }).after(utc(date), true)
  return next ? isoOf(next) : null
}

export function upcoming(rule: string, date: string, n: number): string[] {
  const p = parts(rule)
  return new RRule({ ...p, dtstart: utc(date), count: Math.min(p.count ?? n, n) }).all().map(isoOf)
}

function addMonthsClamped(date: Date, months: number): Date {
  const first = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1))
  return new Date(
    Date.UTC(
      first.getUTCFullYear(),
      first.getUTCMonth(),
      Math.min(date.getUTCDate(), daysInMonth(first.getUTCFullYear(), first.getUTCMonth())),
    ),
  )
}

const DAY_PARTS: (keyof Options)[] = ['byweekday', 'bymonthday', 'byyearday', 'byweekno', 'bymonth', 'bysetpos']
const clampedMax = (monthDays: number[], setpos: number[]) => {
  if (setpos.length !== 1 || setpos[0] !== -1 || !monthDays.length) return null
  const max = Math.max(...monthDays)
  return max >= 29 && Math.min(...monthDays) === 28 && monthDays.length === max - 27 ? max : null
}
const singleMonthDay = (p: Parts) => {
  const monthDays = list(p.bymonthday),
    setpos = list(p.bysetpos)
  return !setpos.length ? monthDays.length === 1 && monthDays[0] > 0 : clampedMax(monthDays, setpos) !== null
}

const plusUtcDays = (date: Date, n: number) => new Date(date.getTime() + n * 86_400_000)
const STEP: Partial<Record<Frequency, (date: Date, n: number) => Date>> = {
  [Frequency.DAILY]: plusUtcDays,
  [Frequency.WEEKLY]: (d, n) => plusUtcDays(d, 7 * n),
  [Frequency.MONTHLY]: addMonthsClamped,
  [Frequency.YEARLY]: (d, n) => addMonthsClamped(d, 12 * n),
}

// Single-day rules act as plain intervals when counted from completion; multi-day/positional patterns keep their rule.
function plainInterval(p: Parts): Parts | null {
  if (p.freq === undefined || !STEP[p.freq]) return null
  const plain: Parts = { ...p }
  for (const key of DAY_PARTS) delete plain[key]
  if (!hasAny(p, DAY_PARTS)) return plain
  if (hasAny(p, ['byyearday', 'byweekno'])) return null
  const ds = days(p)
  if (p.freq === Frequency.WEEKLY)
    return ds.length === 1 && !ds[0].n && !hasAny(p, ['bymonthday', 'bymonth', 'bysetpos']) ? plain : null
  if (p.freq === Frequency.MONTHLY) return !ds.length && !hasAny(p, ['bymonth']) && singleMonthDay(p) ? plain : null
  if (p.freq === Frequency.YEARLY) return !ds.length && list(p.bymonth).length === 1 && singleMonthDay(p) ? plain : null
  return null
}

export type NextOccurrenceOptions = { keepMissedDailyDates?: boolean }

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
  return next ? { due: isoOf(next), rule: count === null ? rule : toRule({ ...p, count: count - 1 }) } : null
}

const ordinal = (n: number) => {
  const v = n % 100
  return `${n}${v >= 11 && v <= 13 ? 'th' : (({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th')}`
}
const POSITION: Record<number, string> = {
  1: 'first',
  2: 'second',
  3: 'third',
  4: 'fourth',
  5: 'fifth',
  [-1]: 'last',
  [-2]: 'second-to-last',
}
const position = (n: number) => POSITION[n] ?? (n > 0 ? ordinal(n) : `${ordinal(-n)}-to-last`)
const joined = (items: string[]) =>
  items.length <= 2 ? items.join(' and ') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
const sameSet = (a: number[], b: number[]) => a.length === b.length && b.every((x) => a.includes(x))
const WEEKDAYS = [0, 1, 2, 3, 4]
const WEEKEND = [5, 6]

function dayKind(ds: Day[]): string {
  const w = ds.map((d) => d.weekday)
  if (sameSet(w, WEEKDAYS)) return 'weekday'
  if (sameSet(w, WEEKEND)) return 'weekend day'
  return w.length === 7 ? 'day' : w.map((x) => DAY_SHORT[x]).join(' or ')
}

function onPart(p: Parts): string | null {
  const ds = days(p),
    monthDays = list(p.bymonthday),
    setpos = list(p.bysetpos)
  if (setpos.length && monthDays.length && !ds.length) {
    const max = clampedMax(monthDays, setpos)
    return max === null ? null : max === 31 ? 'the last day' : `the ${ordinal(max)}`
  }
  if (setpos.length && ds.length) return `the ${joined(setpos.map(position))} ${dayKind(ds)}`
  if (monthDays.length)
    return `the ${joined(monthDays.map((d) => (d === -1 ? 'last day' : d < 0 ? `${position(d)} day` : ordinal(d))))}`
  if (ds.length && ds.every((d) => d.n))
    return `the ${joined(ds.map((d) => `${position(d.n!)} ${DAY_SHORT[d.weekday]}`))}`
  return ds.length ? joined(ds.map((d) => DAY_SHORT[d.weekday])) : null
}

export function ruleLabel(rule: string, from: RepeatFrom = 'due'): string {
  let p: Parts
  try {
    p = parts(rule)
  } catch {
    return 'Repeats'
  }
  if (from === 'done') p = plainInterval(p) ?? p
  const unit = p.freq === undefined ? undefined : UNITS[p.freq]
  if (!unit) return 'Repeats'
  const interval = p.interval ?? 1
  let text = interval === 1 ? `Every ${unit}` : `Every ${interval} ${unit}s`
  const ds = days(p),
    months = list(p.bymonth)

  if (hasAny(p, ['byyearday', 'byweekno'])) {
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
    const monthDays = list(p.bymonthday),
      on = onPart(p)
    if (interval === 1 && months.length === 1 && monthDays.length === 1 && monthDays[0] > 0 && !ds.length) {
      text = `Every year on ${MONTH_SHORT[months[0] - 1]} ${monthDays[0]}`
    } else {
      if (months.length) text += ` in ${joined(months.map((m) => MONTH_LONG[m - 1]))}`
      if (on) text += ` on ${on}`
    }
  }

  if (p.until)
    text += ` until ${MONTH_SHORT[p.until.getUTCMonth()]} ${p.until.getUTCDate()}, ${p.until.getUTCFullYear()}`
  if (p.count) text += ` · ${p.count} left`
  if (from === 'done') text += ' after done'
  return text
}

export type PresetId = 'daily' | 'weekdays' | 'weekly' | 'biweekly' | 'monthDay' | 'monthNth' | 'monthLast' | 'yearly'
export const PRESET_IDS: PresetId[] = [
  'daily',
  'weekdays',
  'weekly',
  'biweekly',
  'monthDay',
  'monthNth',
  'monthLast',
  'yearly',
]

export function presetRule(id: PresetId, due: string): string {
  const d = utc(due),
    code = CODES[weekdayOf(d)],
    day = d.getUTCDate()
  const nth = day + 7 > daysInMonth(d.getUTCFullYear(), d.getUTCMonth()) ? -1 : Math.ceil(day / 7)
  return {
    daily: 'FREQ=DAILY',
    weekdays: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR',
    weekly: `FREQ=WEEKLY;BYDAY=${code}`,
    biweekly: `FREQ=WEEKLY;INTERVAL=2;BYDAY=${code}`,
    monthDay: toRule({ freq: Frequency.MONTHLY, ...monthDayParts(day) }),
    monthNth: `FREQ=MONTHLY;BYDAY=${nth}${code}`,
    monthLast: 'FREQ=MONTHLY;BYMONTHDAY=-1',
    yearly: toRule({ freq: Frequency.YEARLY, bymonth: [d.getUTCMonth() + 1], ...monthDayParts(day) }),
  }[id]
}

export type Freq = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY'
export type CustomRule = {
  freq: Freq
  interval: number
  weekdays: number[]
  monthMode: 'days' | 'nth'
  monthDays: string
  nth: number
  nthKind: (typeof CODES)[number] | 'day' | 'weekday' | 'weekend'
  months: number[]
  end: 'never' | 'until' | 'count'
  until: string
  count: number
}
export type RepeatState = { choice: 'never' | PresetId | 'custom'; from: RepeatFrom; custom: CustomRule; typed: string }

export function customDefaults(due: string): CustomRule {
  const d = utc(due),
    day = d.getUTCDate()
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
    if (!Number.isInteger(n) || n === 0 || n < -31 || n > 31)
      throw new RepeatError(`“${token}” isn't a day of the month. Use numbers like 1, 15 or “last”.`)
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
    } else if (c.nthKind === 'day') p.bymonthday = [c.nth]
    else if (c.nthKind === 'weekday' || c.nthKind === 'weekend') {
      p.byweekday = c.nthKind === 'weekday' ? WEEKDAYS : WEEKEND
      p.bysetpos = [c.nth]
    } else p.byweekday = [RRule[c.nthKind].nth(c.nth)]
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
  const ds = days(p),
    monthDays = list(p.bymonthday),
    setpos = list(p.bysetpos),
    months = list(p.bymonth)

  if (freq === 'DAILY' && (ds.length || monthDays.length || months.length || setpos.length)) return null
  if (freq === 'WEEKLY') {
    if (!ds.length || ds.some((d) => d.n) || monthDays.length || months.length || setpos.length) return null
    c.weekdays = ds.map((d) => d.weekday)
  }
  if (freq === 'MONTHLY' || freq === 'YEARLY') {
    if (freq === 'YEARLY') {
      if (!months.length) return null
      c.months = months
    } else if (months.length) return null
    const clamped = !ds.length ? clampedMax(monthDays, setpos) : null
    if (clamped !== null) {
      c.monthMode = 'days'
      c.monthDays = String(clamped)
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
    } else return null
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

export function stateFor(
  rule: string | null | undefined,
  from: RepeatFrom | null | undefined,
  due: string,
): RepeatState {
  const base: RepeatState = { choice: 'never', from: from ?? 'due', custom: customDefaults(due), typed: '' }
  if (!rule) return base
  const preset = PRESET_IDS.find((id) => presetRule(id, due) === rule)
  if (preset) return { ...base, choice: preset }
  const custom = ruleToCustom(rule, due)
  return custom ? { ...base, choice: 'custom', custom } : { ...base, choice: 'custom', typed: rule }
}

export function resolveRepeat(s: RepeatState, due: string): { rule: string; from: RepeatFrom } | null {
  if (s.choice === 'never') return null
  let rule =
    s.choice === 'custom' ? (s.typed.trim() ? parseRule(s.typed) : customToRule(s.custom)) : presetRule(s.choice, due)
  if (s.from === 'due') rule = pinRule(rule, due)
  if (!firstOnOrAfter(rule, due)) throw new RepeatError('This rule never happens (or has already ended).')
  return { rule, from: s.from }
}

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
