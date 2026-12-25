// Installs the packages in this checkout: `npm run packages`.
// Each agent works in its own worktree, and `npm ci` takes over a minute, 1.4 GB of memory and 1.5 GB of disk in each.
// When another worktree already has exactly the packages in package-lock.json, this shares its files instead (hard
// links: two names for one file on disk), in about a second. Otherwise it runs `npm ci`.
// Deleting or reinstalling packages in one worktree never touches another's. Editing a file inside node_modules by
// hand does, so don't.
import { execFileSync, spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { packagesOutOfDate, parseInstalled, root, type Lockfile } from './check-runner.ts'

const RECORD = 'node_modules/.package-lock.json'

const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8')) as Lockfile
/** npm writes its record last, so a checkout in the middle of an install doesn't count. */
const upToDate = (checkout: string): boolean => {
  const record = join(checkout, RECORD)
  return !packagesOutOfDate(lock, existsSync(record) ? parseInstalled(readFileSync(record, 'utf8')) : undefined)
}

function otherCheckouts(): string[] {
  return execFileSync('git', ['worktree', 'list', '--porcelain', '-z'], { cwd: root, encoding: 'utf8' })
    .split('\0')
    .filter((line) => line.startsWith('worktree '))
    .map((line) => line.slice('worktree '.length))
    .filter((checkout) => checkout !== root)
}

/** Links one checkout's packages into this one. False, with nothing changed here, when it can't. */
function share(from: string): boolean {
  // Beside node_modules, so on the same disk, and ignored by git.
  const fresh = join(root, '.npm/shared-packages')
  rmSync(fresh, { recursive: true, force: true })
  mkdirSync(fresh, { recursive: true })
  // Other dot folders are tools' caches, which they change in place: each checkout keeps its own.
  const entries = readdirSync(join(from, 'node_modules')).filter((name) => name === '.bin' || !name.startsWith('.'))
  const copy = spawnSync('cp', ['-al', '--', ...entries, fresh], { cwd: join(from, 'node_modules'), stdio: 'ignore' })
  // The other checkout may have started an install meanwhile.
  if (copy.status !== 0 || !upToDate(from)) {
    rmSync(fresh, { recursive: true, force: true })
    return false
  }
  // npm rewrites its record in place, so this one is a real copy.
  copyFileSync(join(from, RECORD), join(fresh, '.package-lock.json'))
  rmSync(join(root, 'node_modules'), { recursive: true, force: true })
  renameSync(fresh, join(root, 'node_modules'))
  return true
}

if (upToDate(root)) console.log('The packages already match package-lock.json.')
else {
  const from = otherCheckouts().find((checkout) => upToDate(checkout) && share(checkout))
  if (from) console.log(`Shared the packages of ${from}.`)
  else process.exitCode = spawnSync('npm', ['ci'], { cwd: root, stdio: 'inherit' }).status ?? 1
}
