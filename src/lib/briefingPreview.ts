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

/** A plain-text deck and read time from a briefing's HTML (agent-written, so treated as hostile). */
export function briefingPreview(html: string, title?: string): BriefingPreview {
  const text = proseOf(html, title)
  const words = text.split(' ').filter(Boolean).length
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

// Elements whose contents aren't prose: they go with their tags. (The head needs no entry: everything in it that
// has text is one of these.)
const NOT_PROSE = new Set(['script', 'style', 'noscript', 'template', 'title', 'svg', 'textarea'])

// Formatting that sits inside a word ("<b>Up</b>date"). Every other tag (blocks, links, spans, buttons) keeps the
// words either side of it apart, so a row of links doesn't run together.
const JOINS = new Set(['b', 'i', 'em', 'strong', 'u', 's', 'sup', 'sub', 'small', 'mark', 'code', 'abbr', 'wbr'])

const TAG_NAME = /<(\/?)([a-z][a-z0-9-]*)/iy
const SPACE = /[\t\n\f\r ]/

/**
 * The page's prose as plain text with single spaces, leaving out a leading <h1>/<h2> that repeats the title.
 *
 * One pass from start to end, never looking back, so the time grows with the page's length whatever it holds (a
 * pattern that retries from every "<" took seconds on a long run of unclosed tags). Like the browser, a tag or
 * comment still open at the end of the page drops the rest of it, and a "<" that can't start a tag is text.
 */
function proseOf(html: string, title?: string): string {
  const out: string[] = []
  let seenText = false
  let heading: { name: string; start: number; end?: number } | undefined
  let i = 0
  while (i < html.length) {
    const lt = html.indexOf('<', i)
    const text = html.slice(i, lt < 0 ? html.length : lt)
    if (text) {
      out.push(text)
      if (!seenText && /\S/.test(text)) seenText = true
    }
    if (lt < 0) break

    if (html.startsWith('<!--', lt)) {
      const close = html.indexOf('-->', lt + 4)
      if (close < 0) break
      i = close + 3
      continue
    }
    TAG_NAME.lastIndex = lt
    const tag = TAG_NAME.exec(html)
    if (!tag) {
      // "<!doctype …>", "<?xml …>" and "</ …>" are skipped up to their ">"; any other "<" is text.
      if (/[!?/]/.test(html[lt + 1] ?? '')) {
        const close = html.indexOf('>', lt)
        if (close < 0) break
        i = close + 1
      } else {
        out.push('<')
        i = lt + 1
      }
      continue
    }
    const end = tagEnd(html, TAG_NAME.lastIndex)
    if (end < 0) break
    i = end
    const closing = tag[1] === '/'
    const name = tag[2].toLowerCase()

    if (!closing && NOT_PROSE.has(name) && html[end - 2] !== '/') {
      const close = new RegExp(`</${name}[\\t\\n\\f\\r />]`, 'gi')
      close.lastIndex = end
      const found = close.exec(html)
      if (!found) break
      i = found.index // its closing tag is read next, as a tag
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

/**
 * Where a tag that has its name read up to `from` ends: just past its ">", skipping a ">" inside a quoted attribute
 * value, or -1 when the page ends first. Each character is looked at once.
 */
function tagEnd(html: string, from: number): number {
  for (let i = from; i < html.length; i++) {
    const c = html[i]
    if (c === '>') return i + 1
    if (c !== '=') continue
    let j = i + 1
    while (j < html.length && SPACE.test(html[j])) j++
    const quote = html[j]
    if (quote === '"' || quote === "'") {
      const close = html.indexOf(quote, j + 1)
      if (close < 0) return -1
      i = close
    } else i = j - 1
  }
  return -1
}

/** Entities decoded, spaces collapsed, and none left before closing punctuation or after "(" ("on <a>AWS</a>."). */
const plainText = (text: string) =>
  decodeEntities(text)
    .replace(/\s+/g, ' ')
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
