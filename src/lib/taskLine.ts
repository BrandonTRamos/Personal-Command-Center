import { addDays, isISODate, startOfWeek, toISODate } from './dates'
import { cleanCategory, matchCategory } from './tasks'

/** A stretch of the line, from `start` up to but not including `end`. */
export type Span = { start: number; end: number }
export type TaskLinePart = Span & { kind: 'date' | 'time' | 'category' }
export type TaskLine = {
  /** The line without its recognised parts. Empty when there is nothing else, so there is nothing to add. */
  title: string
  due: string
  dueTime?: string
  category?: string
  /** What was recognised, in the order typed. */
  parts: TaskLinePart[]
}

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const MONTH_NAMES =
  'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?'

// A part is whole words: a space or the line's start before it, then a space, closing punctuation or the line's end.
// `lead` is a small word that belongs to the part when it comes right before it.
const words = (pattern: string, lead: string) =>
  new RegExp(`(^|\\s)(?:${lead}\\s+)?(?:${pattern})(?=[.,;:!?]*(?:\\s|$))`, 'giu')
// A month and day with a year after it is left alone, since the year would be lost. With am or pm it's a time.
const DATE = words(
  `(today|tomorrow)|(next\\s+)?(${WEEKDAYS.join('|')})|(${MONTH_NAMES})\\s+(\\d{1,2})(?!,?\\s+(?:19|20)\\d\\d\\b|\\s?[ap]m\\b)|(\\d{1,2})/(\\d{1,2})`,
  'on',
)
const TIME = words('(\\d{1,2})(?::([0-5]\\d))?\\s?(am|pm)|(\\d{1,2}):([0-5]\\d)', 'at')
const CATEGORY = /(^|\s)#([\p{L}\p{N}_][\p{L}\p{N}_&/'’-]*)(?=[.,;:!?]*(?:\s|$))/giu

const p2 = (n: number) => String(n).padStart(2, '0')

/** That month and day this year, or next year once it has passed. */
function monthAndDay(month: number, day: number, now: Date) {
  const today = toISODate(now)
  const inYear = (year: number) => `${year}-${p2(month)}-${p2(day)}`
  return [now.getFullYear(), now.getFullYear() + 1].map(inYear).find((date) => isISODate(date) && date >= today)
}

function readDate(match: RegExpExecArray, now: Date) {
  const [, , word, next, weekday, monthName, monthNameDay, month, day] = match
  if (word) return toISODate(addDays(now, word.toLowerCase() === 'today' ? 0 : 1))
  if (weekday) {
    const index = WEEKDAYS.indexOf(weekday.toLowerCase())
    // "next Friday" is in the Monday-to-Sunday week after this one. "Friday" is the first one after today.
    if (next) return toISODate(addDays(startOfWeek(now), 7 + ((index + 6) % 7)))
    return toISODate(addDays(now, (index - now.getDay() + 7) % 7 || 7))
  }
  if (monthName) return monthAndDay(MONTHS.indexOf(monthName.slice(0, 3).toLowerCase()) + 1, +monthNameDay, now)
  return monthAndDay(+month, +day, now)
}

function readTime([, , hour, minutes = '00', half, hour24, minutes24]: RegExpExecArray) {
  if (hour24) return +hour24 < 24 ? `${p2(+hour24)}:${minutes24}` : undefined
  if (+hour < 1 || +hour > 12) return undefined
  return `${p2((+hour % 12) + (half.toLowerCase() === 'pm' ? 12 : 0))}:${minutes}`
}

function readCategory([, , name]: RegExpExecArray, categories: string[]) {
  // "#12" is a number, not a category, and a name too long to save whole stays in the title.
  return /\p{L}/u.test(name) && cleanCategory(name) === name ? matchCategory(name, categories) : undefined
}

const overlaps = (a: Span, b: Span) => a.start < b.end && b.start < a.end

/** The last match that reads as a real value and isn't in `skip`. Earlier ones stay in the title. */
function last(
  text: string,
  pattern: RegExp,
  kind: TaskLinePart['kind'],
  read: (match: RegExpExecArray) => string | undefined,
  skip: readonly Span[],
) {
  let found: { part: TaskLinePart; value: string } | undefined
  for (const match of text.matchAll(pattern)) {
    const part = { kind, start: match.index + match[1].length, end: match.index + match[0].length }
    const value = skip.some((span) => overlaps(span, part)) ? undefined : read(match)
    if (value) found = { part, value }
  }
  return found
}

function titleWithout(text: string, parts: TaskLinePart[]) {
  if (!parts.length) return text.trim()
  let title = ''
  let from = 0
  for (const end of [...parts, { start: text.length, end: text.length }]) {
    const piece = text.slice(from, end.start)
    if (!from) title = piece.trimEnd()
    // Punctuation after a removed part closes up to the word before it, or goes when there is none.
    else if (!title) title = piece.replace(/^[\s.,;:!?]+/, '').trimEnd()
    else title = (title + piece.replace(/^\s+(?=[^\s.,;:!?])/, ' ')).trimEnd()
    from = end.end
  }
  return title.replace(/[\s,;:]+$/, '').trim()
}

/**
 * Reads one typed line as a task. `plain` holds stretches the user turned back into words (see `keepPlain`).
 * No date means today, so a line left open past midnight moves on with `now`.
 */
export function parseTaskLine(text: string, now: Date, categories: string[], plain: readonly Span[] = []): TaskLine {
  const date = last(text, DATE, 'date', (match) => readDate(match, now), plain)
  const time = last(text, TIME, 'time', readTime, date ? [...plain, date.part] : plain)
  const category = last(text, CATEGORY, 'category', (match) => readCategory(match, categories), plain)
  const parts = [date, time, category].flatMap((found) => found?.part ?? []).sort((a, b) => a.start - b.start)
  return {
    title: titleWithout(text, parts),
    due: date?.value ?? toISODate(now),
    ...(time && { dueTime: time.value }),
    ...(category && { category: category.value }),
    parts,
  }
}

/** Moves the plain stretches along with an edit, dropping any whose own words changed. */
export function keepPlain(plain: readonly Span[], before: string, after: string): Span[] {
  const shortest = Math.min(before.length, after.length)
  let start = 0
  while (start < shortest && before[start] === after[start]) start++
  let same = 0
  while (same < shortest - start && before[before.length - 1 - same] === after[after.length - 1 - same]) same++
  const end = before.length - same
  const shift = after.length - before.length
  const inWord = (char: string | undefined) => char !== undefined && /[\p{L}\p{N}]/u.test(char)
  return plain.flatMap((span) => {
    const moved =
      end <= span.start ? { start: span.start + shift, end: span.end + shift } : start >= span.end ? span : undefined
    // Typing straight onto the end, such as "Dec 2" to "Dec 25", changes the word too.
    return moved && !inWord(after[moved.start - 1]) && !inWord(after[moved.end]) ? [moved] : []
  })
}
