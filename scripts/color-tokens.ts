import ts from 'typescript'

// Fixed hex colors belong in color tokens, so Light and Dark stay right. Tested in color-tokens.test.ts.
const HEX = /(?<![&\w]|url\(["']?)#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})(?![\w-])/gi
const REASON = /fixed color:\s*[^\s*]/
/** A comment, a string or an unquoted address: whichever starts first holds the other's marks as plain text. */
const CSS_OPAQUE = /\/\*[^]*?\*\/|"(?:\\[^]|[^"\\\n])*"|'(?:\\[^]|[^'\\\n])*'|url\((?!\s*["'])(?:\\[^]|[^)\\])*\)/gi
/** What comes before a color inside `--name: …`, back to the start of its declaration. */
const CSS_TOKEN = /^\s*--[\w-]+\s*:/
const SCRIPT_TOKEN = /(["'])--[\w-]+\1\s*:\s*["'`][^"'`]*$/

export const lineAt = (text: string, index: number) => text.slice(0, index).split('\n').length

const blank = (text: string) => text.replace(/[^\n]/g, ' ')

interface Comment {
  text: string
  index: number
}

/** The stylesheet with comments blanked, and the marks inside strings and addresses that would end a declaration. */
export function readStylesheet(text: string): { code: string; comments: Comment[] } {
  const comments: Comment[] = []
  const code = text.replace(CSS_OPAQUE, (part, index: number) => {
    if (!part.startsWith('/*')) return part.replace(/[;{}]/g, ' ')
    comments.push({ text: part, index })
    return blank(part)
  })
  return { code, comments }
}

/** The component with comments blanked. TypeScript finds them: strings, patterns and page text can hold // and /*. */
export function readScript(text: string): { code: string; comments: Comment[] } {
  const source = ts.createSourceFile('file.tsx', text, ts.ScriptTarget.Latest, false, ts.ScriptKind.TSX)
  const ends = new Map<number, number>()
  const add = (start: number, end: number) => void ends.set(start, end)
  const visit = (node: ts.Node) => {
    if (node.kind === ts.SyntaxKind.JsxText) return
    const children = node.getChildren(source)
    children.forEach(visit)
    if (children.length) return
    ts.forEachTrailingCommentRange(text, node.pos, add)
    ts.forEachLeadingCommentRange(text, node.pos, add)
  }
  visit(source)
  let code = text
  const comments = [...ends].map(([index, end]) => {
    const comment = text.slice(index, end)
    code = code.slice(0, index) + blank(comment) + code.slice(end)
    return { text: comment, index }
  })
  return { code, comments }
}

/** The lines a comment with a reason covers: its own, or the next one when it stands alone. */
export function excusedLines(code: string, comments: Comment[], reason = REASON): Set<number> {
  const lines = code.split('\n')
  const excused = new Set<number>()
  for (const { text: comment, index } of comments) {
    if (!reason.test(comment)) continue
    const line = lineAt(code, index + comment.length)
    // JSX wraps a comment in braces.
    const alone = /^[\s{}]*$/.test(lines[line - 1])
    excused.add(alone ? line + 1 : line)
  }
  return excused
}

/** The fixed hex colors in a stylesheet or component that don't define a color token and give no reason. */
export function fixedColors(file: string, text: string): string[] {
  const css = file.endsWith('.css')
  // Blanked, not removed, so every line and position stays the same.
  const { code, comments } = css ? readStylesheet(text) : readScript(text)
  const excused = excusedLines(code, comments)
  const errors: string[] = []
  for (const { 0: color, index } of code.matchAll(HEX)) {
    const before = code.slice(0, index)
    const declaration = before.slice(Math.max(...[';', '{', '}'].map((mark) => before.lastIndexOf(mark))) + 1)
    // A selector, such as #add, runs up to a brace. A declaration ends before the next one.
    if (css && (/^[^;{}]*\{/.test(code.slice(index)) || CSS_TOKEN.test(declaration))) continue
    if (!css && SCRIPT_TOKEN.test(before)) continue
    const line = lineAt(code, index)
    if (excused.has(line)) continue
    errors.push(
      `${file}:${line} uses the fixed color ${color}. Use a color token, var(--name), or define one with its Light and Dark values. To keep it, write /* fixed color: reason */ on the same line or the line above.`,
    )
  }
  return errors
}
