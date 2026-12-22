import { Buffer } from 'node:buffer'

const MAX_INDEX_BYTES = 12_000
const MAX_LINE_CHARACTERS = 1000
const LINE_ENDING = /\r\n?|\n/

export function docViolations(index: string, references: Record<string, string>): string[] {
  const errors: string[] = []
  const bytes = Buffer.from(index)
  if (bytes.length > MAX_INDEX_BYTES) {
    // If the limit splits a CRLF pair, the LF still belongs to the preceding line.
    const prefix = bytes.subarray(0, MAX_INDEX_BYTES).toString()
    const line = (bytes[MAX_INDEX_BYTES] === 10 ? prefix.replace(/\r$/, '') : prefix).split(LINE_ENDING).length
    errors.push(
      `AGENTS.md:${line} exceeds ${MAX_INDEX_BYTES} bytes (${bytes.length} total). Move feature detail into its reference doc.`,
    )
  }
  for (const [file, text] of Object.entries(references)) {
    text.split(LINE_ENDING).forEach((line, i) => {
      if ([...line].length > MAX_LINE_CHARACTERS) {
        errors.push(
          `${file}:${i + 1} exceeds ${MAX_LINE_CHARACTERS} characters. Split the text into shorter lines, one rule per line.`,
        )
      }
    })
  }
  return errors
}

/** A file name an agent would go looking for, as against a rule, a branch or a package with a slash in it. */
const FILE_NAME = /[\w-]\.(tsx?|mjs|js|json|md|ya?ml|css|html|svg|sh|py|swift|plist)$/
/** What can stand around a path in a command or code. */
const PATH_BREAK = /[\s"'(),;=]+/
/** A line, a range of lines or a heading after a path: `:12`, `:10-20`, `#top`. */
const PLACE_IN_FILE = /(#.*|(:\d+(-\d+)?)+)$/
const WILDCARD_OR_PLACEHOLDER = /[*<>{}…]/
/** Named in the docs but written by a build or a command, so not in the repo. */
const GENERATED = new Set(['amplify_outputs.json', 'sw.js'])

/**
 * The files and folders named in backticks that aren't in the repo. A path from a top folder must match whole;
 * a shorter one (`notify/plan.ts`, `tasks.ts`) must be the end of some file's path.
 */
export function missingPaths(documents: Record<string, string>, files: string[]): string[] {
  const fromRoot = new Set<string>()
  const endings = new Set<string>()
  const topFolders = new Set<string>()
  for (const file of files) {
    const parts = file.split('/')
    if (parts.length > 1) topFolders.add(parts[0])
    parts.forEach((_, i) => {
      fromRoot.add(parts.slice(0, i + 1).join('/'))
      endings.add(parts.slice(i).join('/'))
    })
  }
  const missing = (path: string) => {
    if (WILDCARD_OR_PLACEHOLDER.test(path) || GENERATED.has(path)) return false
    // Outside the repo: an absolute path, a home folder or an address.
    if (/^[/~]|:\/\//.test(path)) return false
    if (path.includes('/') && topFolders.has(path.split('/')[0])) return !fromRoot.has(path.replace(/\/$/, ''))
    return FILE_NAME.test(path) && !endings.has(path)
  }

  const errors: string[] = []
  for (const [document, text] of Object.entries(documents)) {
    text.split(LINE_ENDING).forEach((line, i) => {
      for (const [, code] of line.matchAll(/`([^`]+)`/g)) {
        for (const word of code.split(PATH_BREAK)) {
          const path = word.replace(/^\.\//, '').replace(PLACE_IN_FILE, '')
          if (missing(path))
            errors.push(
              `${document}:${i + 1} names ${path}, which is not in the repo. Correct the path, or remove it if the file is gone.`,
            )
        }
      }
    })
  }
  return errors
}

const NOTES = /\.md$|^docs\/|^\.scratch\//

/** `changed`: the files that differ from the merge base with `main`, or undefined when there is no merge base. */
export function changelogRule(changed: string[] | undefined): { errors: string[]; skipped?: string } {
  if (!changed)
    return {
      errors: [],
      skipped:
        'Skipped: the changelog rule, because this branch has no merge base with main here. Run: git fetch origin main (add --unshallow in a shallow clone)',
    }
  const app = changed.find((file) => !NOTES.test(file))
  if (!app || changed.includes('CHANGELOG.md')) return { errors: [] }
  return {
    errors: [
      `CHANGELOG.md has no change, but this branch changes more than notes (${app}). Add a line in plain language under today's date.`,
    ],
  }
}
