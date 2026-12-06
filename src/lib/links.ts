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
 * and never hands them to the matching app, so Gmail links open the Gmail app (its `googlegmail://` scheme) instead.
 * It opens to the inbox: the app has no working link to a single email (`googlegmail:///cv=<thread>/…` gives
 * "Unable to understand the link"). Everything else is left as it is.
 */
export function appHref(href: string, appleMobile: boolean): string {
  if (!appleMobile) return href
  let url: URL
  try {
    url = new URL(href)
  } catch {
    return href
  }
  return url.hostname === 'mail.google.com' ? 'googlegmail://' : href
}

/** `href` and, for web links, `target`/`rel` to open them outside the app. App links (mailto:, googlegmail:) open directly. */
export function linkAttrs(href: string, appleMobile: boolean): { href: string; target?: string; rel?: string } {
  const to = appHref(href, appleMobile)
  return /^https?:/i.test(to) ? { href: to, target: '_blank', rel: 'noopener noreferrer' } : { href: to }
}

// The video services a meeting link is recognised for: the exact host, or (with `sub`) any subdomain of it too.
const MEETING_SERVICES: { label: string; hosts: string[]; sub?: boolean }[] = [
  { label: 'Join Meet', hosts: ['meet.google.com'] },
  { label: 'Join Zoom', hosts: ['zoom.us', 'zoom.com'], sub: true },
  { label: 'Join Teams', hosts: ['teams.microsoft.com', 'teams.live.com'] },
  { label: 'Join Webex', hosts: ['webex.com'], sub: true },
  { label: 'Join FaceTime', hosts: ['facetime.apple.com'] },
]

/** The words on a meeting's Join button: "Join Meet", "Join Zoom", "Join Teams", "Join Webex", "Join FaceTime", else "Join". */
export function meetingJoinLabel(url: string): string {
  let host: string
  try {
    host = new URL(url).hostname.toLowerCase()
  } catch {
    return 'Join'
  }
  const service = MEETING_SERVICES.find((s) => s.hosts.some((h) => host === h || (s.sub && host.endsWith(`.${h}`))))
  return service?.label ?? 'Join'
}
