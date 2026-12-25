// Remembers what each slow check last passed on, so `npm run check` can skip one when nothing it reads has changed.
// It compares contents, never dates. When unsure it runs the check. GitHub never skips (check-runner.ts).
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

export interface Reads {
  /** Git pathspecs of everything in the repo the check reads. Too many only costs a run; too few hides a failure. */
  files: string[]
  /** A folder git ignores that the check also reads. */
  generated?: string
  /** What the check makes for others. When it is gone the check runs again. */
  makes?: string
}

const INSTALLED = 'node_modules/.package-lock.json'

function filesUnder(folder: string): string[] {
  if (!existsSync(folder)) return []
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
}

/** Changes whenever the command, Node.js, the installed packages or a file the check reads does. */
export function fingerprint(root: string, run: string, { files, generated }: Reads): string {
  // Tracked files, with their changes, and new ones that git doesn't ignore.
  const listed = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...files], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  }).split('\0')
  const paths = [...new Set(listed.filter(Boolean).map((file) => join(root, file)))]
  if (generated) paths.push(...filesUnder(join(root, generated)))
  paths.push(join(root, INSTALLED))
  const hash = createHash('sha256').update(`${run}\0${process.version}\0`)
  for (const path of paths.sort()) {
    // A deleted file is still in git's list until the deletion is staged.
    const contents = existsSync(path) ? readFileSync(path) : undefined
    hash.update(`${path.slice(root.length)}\0${contents?.length ?? 'gone'}\0`)
    if (contents) hash.update(contents)
  }
  return hash.digest('hex')
}

/** Whether the check passed on exactly this. */
export function passedBefore(record: string, print: string, root: string, { makes }: Reads): boolean {
  if (makes && !existsSync(join(root, makes))) return false
  return existsSync(record) && readFileSync(record, 'utf8') === print
}

export function rememberPass(record: string, print: string): void {
  mkdirSync(dirname(record), { recursive: true })
  writeFileSync(record, print)
}
