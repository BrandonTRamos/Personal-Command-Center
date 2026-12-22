import { excusedLines, lineAt, readScript, readStylesheet } from './color-tokens.ts'

// Seven text sizes and three weights, all tokens in src/index.css, so a page can't add its own.
// Tested in text-tokens.test.ts.
const TOKENS: Record<string, string> = {
  '--size-label': '12px',
  '--size-detail': '14px',
  '--size-row': '16px',
  '--size-section': '20px',
  '--size-phone-title': '30px',
  '--size-desktop-title': '36px',
  '--size-total': '44px',
  '--weight-text': '500',
  '--weight-strong': '600',
  '--weight-bold': '700',
}
const REASON = /fixed text:\s*[^\s*]/
const CSS_DECLARATION = /(?<![\w-])(font|font-size|font-weight|--(?:size|weight)-[\w-]+)\s*:\s*([^;{}]+)/g
/** A style object's property or an SVG attribute. */
const SCRIPT_DECLARATION =
  /(?<![\w-])(font|fontSize|fontWeight)\s*(?::|=(?![=>]))\s*\{?\s*("[^"]*"|'[^']*'|`[^`]*`|[\d.]+)/g

function allowed(name: string, value: string): boolean {
  if (name.startsWith('--')) return TOKENS[name] === value
  if (value === 'inherit') return true
  const token = /^var\((--[\w-]+)\)$/.exec(value)?.[1]
  if (!token || !(token in TOKENS)) return false
  return /size/i.test(name) ? token.startsWith('--size-') : /weight/i.test(name) && token.startsWith('--weight-')
}

/** The text sizes and weights in a stylesheet or component that aren't tokens and give no reason. */
export function looseText(file: string, text: string): string[] {
  const css = file.endsWith('.css')
  const { code, comments } = css ? readStylesheet(text) : readScript(text)
  const excused = excusedLines(code, comments, REASON)
  return [...code.matchAll(css ? CSS_DECLARATION : SCRIPT_DECLARATION)].flatMap(
    ({ 0: found, 1: name, 2: raw, index }) => {
      const value = raw.trim().replace(/^["'`]|["'`]$/g, '')
      const line = lineAt(code, index)
      if (allowed(name, value) || excused.has(line)) return []
      return `${file}:${line} sets ${found.trim()}. Use one of the seven sizes, var(--size-…), or three weights, var(--weight-…), in src/index.css. To keep it, write /* fixed text: reason */ on the same line or the line above.`
    },
  )
}
