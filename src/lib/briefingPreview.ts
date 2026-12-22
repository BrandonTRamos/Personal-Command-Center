// A briefing's deck and read time, read from its saved page with plain string work: nothing in the page runs.
import type { Briefing } from '../data/types'

/** What a list or the hero card can say about a briefing before it's opened, read from its saved page. */
export type BriefingPreview = {
  /** The opening prose as plain text, cut on a word to about 160 characters; '' when the page has none. */
  deck: string
  /** Minutes to read at about 220 words a minute (at least 1), or null under 20 words. */
  readMinutes: number | null
}

/** Previews are per page: a briefing republished under the same id (same agent and key) gets a new one. */
export const previewKey = (b: Briefing) => `${b.id}@${b.publishedAt}`

const WORDS_PER_MINUTE = 220
/** Fewer words than this gets no read time. */
const MIN_WORDS = 20
const DECK_LENGTH = 160
/** A cut on a word ending earlier than this cuts mid-word instead, so a deck isn't left short by one long word. */
const DECK_MIN = 100

export function briefingPreview(html: string, title?: string): BriefingPreview {
  const text = proseOf(html, title)
  let words = text ? 1 : 0
  for (let i = text.indexOf(' '); i !== -1; i = text.indexOf(' ', i + 1)) words++
  return {
    deck: deckOf(text),
    readMinutes: words >= MIN_WORDS ? Math.max(1, Math.round(words / WORDS_PER_MINUTE)) : null,
  }
}

/** The text, or its first 160 characters or so ending on a whole word and an ellipsis. */
function deckOf(text: string): string {
  if (text.length <= DECK_LENGTH) return text
  // Up to one character past the limit, so a word ending right at it is kept.
  const space = text.lastIndexOf(' ', DECK_LENGTH)
  const cut = text.slice(0, space > DECK_MIN ? space : DECK_LENGTH)
  return `${cut.replace(/[\s,;:]+$/, '')}…`
}

const NOT_PROSE = new Set(['script', 'style', 'noscript', 'template', 'title', 'svg', 'textarea'])
const NOT_PROSE_CLOSE = new Map([...NOT_PROSE].map((n) => [n, new RegExp(`</${n}[\\t\\n\\f\\r />]`, 'gi')]))

// Formatting that sits inside a word ("<b>Up</b>date"). Every other tag keeps surrounding words apart.
const JOINS = new Set(['b', 'i', 'em', 'strong', 'u', 's', 'sup', 'sub', 'small', 'mark', 'code', 'abbr', 'wbr'])

const isAlpha = (c: number) => (c >= 97 && c <= 122) || (c >= 65 && c <= 90)
const isTagChar = (c: number) => isAlpha(c) || (c >= 48 && c <= 57) || c === 45
const isSpace = (c: number) => c === 32 || c === 9 || c === 10 || c === 13 || c === 12

/**
 * The page's prose as plain text with single spaces, leaving out a leading <h1>/<h2> that repeats the title.
 *
 * One pass from start to end, never looking back, so the time grows with the page's length whatever it holds. Like the
 * browser, a tag or comment still open at the end of the page drops the rest of it, and a "<" that can't start a tag is text.
 */
function proseOf(html: string, title?: string): string {
  const out: string[] = []
  let seenText = false
  let heading: { name: string; start: number; end?: number } | undefined
  let i = 0
  const len = html.length
  while (i < len) {
    const lt = html.indexOf('<', i)
    const sliceEnd = lt < 0 ? len : lt
    if (sliceEnd > i) {
      const chunk = html.slice(i, sliceEnd)
      out.push(chunk)
      if (!seenText) {
        for (let k = i; k < sliceEnd; k++) {
          if (!isSpace(html.charCodeAt(k))) {
            seenText = true
            break
          }
        }
      }
    }
    if (lt < 0) break

    const nextC = html.charCodeAt(lt + 1)
    if (nextC === 33 && html.startsWith('<!--', lt)) {
      const close = html.indexOf('-->', lt + 4)
      if (close < 0) break
      i = close + 3
      continue
    }
    const closing = nextC === 47
    const nameStart = closing ? lt + 2 : lt + 1
    if (!isAlpha(html.charCodeAt(nameStart))) {
      // "<!doctype …>", "<?xml …>" and "</ …>" are skipped up to their ">"; any other "<" is text.
      if (nextC === 33 || nextC === 63 || closing) {
        const close = html.indexOf('>', lt)
        if (close < 0) break
        i = close + 1
      } else {
        let j = lt + 1
        while (j < len && html.charCodeAt(j) === 60) j++
        if (j < len && j > lt + 1) j--
        out.push(html.slice(lt, j))
        i = j
      }
      continue
    }
    let nameEnd = nameStart + 1
    while (nameEnd < len && isTagChar(html.charCodeAt(nameEnd))) nameEnd++
    const end = tagEnd(html, nameEnd)
    if (end < 0) break
    i = end
    const name = html.slice(nameStart, nameEnd).toLowerCase()

    if (!closing && NOT_PROSE.has(name) && html.charCodeAt(end - 2) !== 47) {
      const close = NOT_PROSE_CLOSE.get(name)!
      close.lastIndex = end
      const found = close.exec(html)
      if (!found) break
      i = found.index
      continue
    }
    if ((name === 'h1' || name === 'h2') && !heading && !closing && !seenText) heading = { name, start: out.length }
    else if (closing && heading?.name === name && heading.end === undefined) heading.end = out.length
    if (!JOINS.has(name)) out.push(' ')
  }

  if (title && heading?.end !== undefined) {
    const words = plainText(out.slice(heading.start, heading.end).join(''))
    if (sameWords(words, title)) out.splice(heading.start, heading.end - heading.start)
  }
  return plainText(out.join(''))
}

function tagEnd(html: string, from: number): number {
  if (html.charCodeAt(from) === 62) return from + 1
  for (let i = from; i < html.length; i++) {
    const c = html.charCodeAt(i)
    if (c === 62) return i + 1
    if (c !== 61) continue
    let j = i + 1
    while (j < html.length && isSpace(html.charCodeAt(j))) j++
    const quote = html.charCodeAt(j)
    if (quote === 34 || quote === 39) {
      const close = html.indexOf(quote === 34 ? '"' : "'", j + 1)
      if (close < 0) return -1
      i = close
    } else i = j - 1
  }
  return -1
}

/** Entities decoded, spaces collapsed, and none left before closing punctuation or after "(" ("on <a>AWS</a>."). */
const plainText = (text: string) =>
  decodeEntities(text)
    // Skips the single spaces that are already right, which is nearly all of them.
    .replace(/\s{2,}|[^\S ]/g, ' ')
    .replace(/ (?=[.,;:!?)])/g, '')
    .replace(/\( /g, '(')
    .trim()

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  mdash: '—',
  ndash: '–',
  hellip: '…',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
  middot: '·',
  bull: '•',
}

/**
 * "&amp;" → "&", "&#39;" → "'", "&#x2603;" → "☃"; unknown names, and numbers that aren't a character (half of a
 * surrogate pair, or past the last one), stay as written. One pass, so "&amp;lt;" → "&lt;".
 */
function decodeEntities(text: string): string {
  if (!text.includes('&')) return text
  return text.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (whole, name: string) => {
    if (name[0] === '#') {
      const code = name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10)
      const isCharacter = code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff)
      return isCharacter ? String.fromCodePoint(code) : whole
    }
    return ENTITIES[name.toLowerCase()] ?? whole
  })
}

/** Letters and digits only, lower case: "Markets: Digest!" and "markets digest" are the same. */
const sameWords = (a: string, b: string) => {
  const key = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
  return key(a) === key(b)
}
