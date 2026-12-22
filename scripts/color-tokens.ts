// Fixed hex colors belong in color tokens, so Light and Dark stay right. Tested in color-tokens.test.ts.
const HEX = /(?<![&\w]|url\(["']?)#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})(?![\w-])/gi
const REASON = /fixed color:\s*[^\s*]/
const CSS_COMMENT = /\/\*[^]*?\*\//g
// Not the // of an address.
const SCRIPT_COMMENT = /\/\*[^]*?\*\/|(?<!:)\/\/.*/g
/** What comes before a color inside `--name: …`, back to the start of its declaration. */
const CSS_TOKEN = /^\s*--[\w-]+\s*:/
const SCRIPT_TOKEN = /(["'])--[\w-]+\1\s*:\s*["'`][^"'`]*$/

const lineAt = (text: string, index: number) => text.slice(0, index).split('\n').length

/** The lines a comment with a reason covers: its own, or the next one when it stands alone. */
function excusedLines(text: string, code: string, comments: RegExp): Set<number> {
  const lines = code.split('\n')
  const excused = new Set<number>()
  for (const { 0: comment, index } of text.matchAll(comments)) {
    if (!REASON.test(comment)) continue
    const line = lineAt(text, index + comment.length)
    // JSX wraps a comment in braces.
    const alone = /^[\s{}]*$/.test(lines[line - 1])
    excused.add(alone ? line + 1 : line)
  }
  return excused
}

/** The fixed hex colors in a stylesheet or component that don't define a color token and give no reason. */
export function fixedColors(file: string, text: string): string[] {
  const css = file.endsWith('.css')
  const comments = css ? CSS_COMMENT : SCRIPT_COMMENT
  // Blanked, not removed, so every line and position stays the same.
  const code = text.replace(comments, (comment) => comment.replace(/[^\n]/g, ' '))
  const excused = excusedLines(text, code, comments)
  const errors: string[] = []
  for (const { 0: color, index } of code.matchAll(HEX)) {
    const before = code.slice(0, index)
    const declaration = before.slice(Math.max(...[';', '{', '}'].map((mark) => before.lastIndexOf(mark))) + 1)
    // An id selector, such as #add, has no property before it.
    if (css && (!declaration.includes(':') || CSS_TOKEN.test(declaration))) continue
    if (!css && SCRIPT_TOKEN.test(before)) continue
    const line = lineAt(code, index)
    if (excused.has(line)) continue
    errors.push(
      `${file}:${line} uses the fixed color ${color}. Use a color token, var(--name), or define one with its Light and Dark values. To keep it, write /* fixed color: reason */ on the same line or the line above.`,
    )
  }
  return errors
}
