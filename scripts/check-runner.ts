import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fingerprint, passedBefore, rememberPass, type Reads } from './check-inputs.ts'
import { takeTurn } from './machine-turn.ts'

export interface Check {
  name: string
  /** A shell command. It passes when it exits with 0. */
  run: string
  /** Checks that must finish first, whether or not they pass. */
  after?: string[]
  /** Everything it reads. With this, it is skipped when none of that changed since it last passed (check-inputs.ts). */
  reads?: Reads
  /** Takes a few seconds at most, so it needn't wait for a turn on a busy computer (machine-turn.ts). */
  light?: boolean
}

interface Options {
  /** The most checks to run at once. */
  limit: number
  /** Print all of every check's output, not only a shortened failure. */
  full: boolean
  /** The folder for each check's full log. */
  logs: string
  /** The checkout whose files decide whether a check can be skipped. Without it every check runs. */
  skipIn?: string
  print: (text: string) => void
}

/** The most characters of a failure's output to print: the start, then the end, where test runners sum up. */
const START = 1500
const END = 2500

function shorten(output: string): string {
  if (output.length <= START + END) return output
  const left = output.length - START - END
  return `${output.slice(0, START)}\n… ${left} characters left out …\n${output.slice(-END)}`
}

/** Runs a command to its end. Its output and errors come back together, in the order they were written. */
function execute(command: string): Promise<{ output: string; problem?: string }> {
  return new Promise((resolve) => {
    const child = spawn(command, { shell: true, stdio: ['ignore', 'pipe', 'pipe'] })
    const chunks: Buffer[] = []
    child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk))
    child.stderr.on('data', (chunk: Buffer) => chunks.push(chunk))
    const finish = (problem?: string) => resolve({ output: Buffer.concat(chunks).toString().trim(), problem })
    child.on('error', (error) => finish(error.message))
    child.on('close', (code, signal) =>
      finish(code === 0 ? undefined : signal ? `stopped by ${signal}` : `exit ${code}`),
    )
  })
}

/** The named checks and any they need, or all of them when none is named. `except` first: all but the named ones. */
export function selectChecks(checks: Check[], names: string[]): Check[] {
  if (!names.length) return checks
  const find = (name: string) => {
    const check = checks.find((one) => one.name === name)
    if (!check) throw new Error(`No check named "${name}". Checks: ${checks.map((one) => one.name).join(', ')}`)
    return check
  }
  if (names[0] === 'except') {
    const left = names.slice(1).map(find)
    return checks.filter((check) => !left.includes(check))
  }
  const wanted = new Set<string>()
  const add = (name: string) => {
    if (wanted.has(name)) return
    wanted.add(name)
    find(name).after?.forEach(add)
  }
  names.forEach(add)
  return checks.filter((check) => wanted.has(check.name))
}

/** Runs every check, whatever fails, and reports each as it finishes. True when all passed. */
export async function runChecks(checks: Check[], { limit, full, logs, skipIn, print }: Options): Promise<boolean> {
  mkdirSync(logs, { recursive: true })
  const waiting = [...checks]
  const running = new Map<string, Promise<void>>()
  const failed = new Set<string>()

  const runOne = async ({ name, run, reads }: Check) => {
    const started = Date.now()
    const record = join(logs, `${name}.passed`)
    const before = skipIn && reads ? fingerprint(skipIn, run, reads) : undefined
    if (skipIn && reads && before && passedBefore(record, before, skipIn, reads)) {
      print(`✓ ${name} (nothing it reads changed since it passed)`)
      running.delete(name)
      return
    }
    const { output, problem } = await execute(run)
    const seconds = `${Math.round((Date.now() - started) / 1000)}s`
    const log = join(logs, `${name}.log`)
    writeFileSync(log, `${output}\n`)
    if (problem) {
      failed.add(name)
      print(`✗ ${name} failed (${problem}, ${seconds})\n${full ? output : shorten(output)}\nFull log: ${log}\n`)
    } else {
      // A rule that couldn't run must not look like one that passed.
      const skipped = output.split('\n').filter((line) => line.startsWith('Skipped: '))
      print(full ? `✓ ${name} (${seconds})\n${output}\n` : [`✓ ${name} (${seconds})`, ...skipped].join('\n'))
      // A file that changed while it ran may have been read before the change, so that pass proves nothing.
      if (skipIn && reads && before === fingerprint(skipIn, run, reads)) rememberPass(record, before)
    }
    running.delete(name)
  }

  while (waiting.length || running.size) {
    const unfinished = new Set([...waiting.map((check) => check.name), ...running.keys()])
    for (const check of [...waiting]) {
      if (running.size >= limit) break
      if (check.after?.some((name) => unfinished.has(name))) continue
      waiting.splice(waiting.indexOf(check), 1)
      // Starts it after it is in the list, as a skipped one finishes at once.
      running.set(
        check.name,
        Promise.resolve().then(() => runOne(check)),
      )
    }
    if (!running.size) throw new Error(`These checks wait for each other: ${[...unfinished].join(', ')}`)
    // Each finished check makes room for the next.
    await Promise.race(running.values())
  }

  // In the list's order, not the order they finished in.
  const names = checks.map((check) => check.name).filter((name) => failed.has(name))
  if (names.length) print(`Failed: ${names.join(', ')}`)
  return !names.length
}

export const root = dirname(import.meta.dirname)

/** Runs the checks named on the command line, or all of them. Exits with 1 when one fails and 2 when none could run. */
export async function runNamedChecks(checks: Check[], limit: number): Promise<void> {
  process.chdir(root)
  try {
    const selected = selectChecks(checks, process.argv.slice(2))
    if (!selected.every((check) => check.light)) await takeTurn()
    const passed = await runChecks(selected, {
      limit,
      // The logs are gone when the job ends, so there all the output goes in the job's own log.
      full: process.env.GITHUB_ACTIONS === 'true',
      logs: join(root, 'node_modules/.cache/checks'),
      skipIn: process.env.CI || process.env.FRESH ? undefined : root,
      print: (text) => console.log(text),
    })
    if (!passed) process.exitCode = 1
  } catch (error) {
    console.error((error as Error).message)
    process.exitCode = 2
  }
}

export interface Lockfile {
  packages: Record<string, { version?: string; optional?: boolean; inBundle?: boolean }>
}

/** npm's record of the installed packages, or undefined when it is damaged, as after an install cut short. */
export function parseInstalled(text: string): Lockfile | undefined {
  try {
    const record = JSON.parse(text) as Lockfile | null
    return record?.packages ? record : undefined
  } catch {
    return undefined
  }
}

/** Whether the installed packages (npm's own record of them) differ from the lockfile. */
export function packagesOutOfDate(lock: Lockfile, installed: Lockfile | undefined): boolean {
  if (!installed) return true
  const missing = Object.entries(lock.packages).some(([path, { version, optional, inBundle }]) => {
    // '' is this app itself. A bundled package comes inside its parent, and npm doesn't always record it.
    if (path === '' || inBundle) return false
    const found = installed.packages[path]
    // npm leaves out optional packages made for other systems.
    return found ? found.version !== version : !optional
  })
  return missing || Object.keys(installed.packages).some((path) => !lock.packages[path])
}
