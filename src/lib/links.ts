export type LinkPart = { text: string; href?: string }

// Web addresses (with http(s):// or starting www.) and email addresses.
const LINK_RE = /\b(?:https?:\/\/|www\.)[^\s<>"']+|[\w.+-]+@[\w-]+(?:\.[\w-]+)+/gi

const count = (s: string, ch: string) => s.split(ch).length - 1

/** Trailing punctuation belongs to the sentence, not the link. A closing bracket stays only if the link opened it. */
function trimEnd(raw: string): string {
  let s = raw
  for (;;) {
    const last = s.at(-1) ?? ''
    if (last === ')' && count(s, '(') >= count(s, ')')) return s
    if (last === ']' && count(s, '[') >= count(s, ']')) return s
    if (!/[.,;:!?'")\]]/.test(last)) return s
    s = s.slice(0, -1)
  }
}

/** Splits text into plain runs and links, so links can be rendered clickable. */
export function splitLinks(text: string): LinkPart[] {
  const parts: LinkPart[] = []
  let last = 0
  for (const match of text.matchAll(LINK_RE)) {
    const start = match.index
    const raw = trimEnd(match[0])
    if (!raw) continue
    if (start > last) parts.push({ text: text.slice(last, start) })
    const isWeb = /^(https?:\/\/|www\.)/i.test(raw)
    const href = isWeb ? (raw.toLowerCase().startsWith('www.') ? `https://${raw}` : raw) : `mailto:${raw}`
    parts.push({ text: raw, href })
    last = start + raw.length
  }
  if (last < text.length) parts.push({ text: text.slice(last) })
  return parts
}

/** Every link in the given texts, without duplicates. */
export function findLinks(...texts: (string | null | undefined)[]): Required<LinkPart>[] {
  const seen = new Map<string, Required<LinkPart>>()
  for (const text of texts) {
    for (const p of splitLinks(text ?? '')) if (p.href && !seen.has(p.href)) seen.set(p.href, p as Required<LinkPart>)
  }
  return [...seen.values()]
}

/**
 * Where a link should really go on this device. On an iPhone or iPad a home-screen app opens web links in the browser
 * and never hands them to the matching app, so Gmail links go to the Gmail app (its `googlegmail://` scheme) instead:
 * to the email itself when the link names its thread (`#all/thread-f:<decimal>|msg-f:…`, as agents send them, or a
 * 16-character hex id), else to the inbox. Everything else is left as it is.
 */
export function appHref(href: string, appleMobile: boolean): string {
  if (!appleMobile) return href
  let url: URL
  try {
    url = new URL(href)
  } catch {
    return href
  }
  if (url.hostname !== 'mail.google.com') return href
  // https://mail.google.com/mail/u/1/#inbox/18c2f0a1b2c3d4e5 → account 1, thread 18c2f0a1b2c3d4e5
  const account = /\/u\/(\d+)/.exec(url.pathname)?.[1] ?? '0'
  const thread = gmailThread(decodeURIComponent(url.hash))
  return thread ? `googlegmail:///cv=${thread}/accounts/${account}/label/all` : 'googlegmail://'
}

/**
 * The thread id the Gmail app wants (hex) from a Gmail web link's `#…` part: "#all/thread-f:1879870014255362772|msg-f:…"
 * (the same id in decimal) or "#inbox/1a16a3d1679972d4". Null for ids it can't use, like the newer "FMfcg…" ones.
 */
function gmailThread(hash: string): string | null {
  const decimal = /thread-f:(\d{1,20})/.exec(hash)?.[1]
  if (decimal) return BigInt(decimal).toString(16)
  const last = hash.split('/').at(-1) ?? ''
  return /^[0-9a-f]{16}$/i.test(last) ? last : null
}

/** `href` and, for web links, `target`/`rel` to open them outside the app. App links (mailto:, googlegmail:) open directly. */
export function linkAttrs(href: string, appleMobile: boolean): { href: string; target?: string; rel?: string } {
  const to = appHref(href, appleMobile)
  return /^https?:/i.test(to) ? { href: to, target: '_blank', rel: 'noopener noreferrer' } : { href: to }
}
