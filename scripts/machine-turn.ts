// Heavy checks take turns on Brandon's computer, whatever checkout they run in: several agents work at once, and all
// of their tests, builds and browsers together once needed six times its cores, so timing tests failed everywhere.
// A turn is a file locked with `flock`. The system frees it when its holder ends, however it ends, so a check that was
// killed never blocks the next. Without `flock` (macOS), and on build machines, nothing waits.
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { availableParallelism, tmpdir, userInfo } from 'node:os'
import { join } from 'node:path'

/** Set for everything the holder starts, so a check that starts another doesn't wait for itself. */
const HELD = 'COMMAND_CENTER_TURN'

/** One heavy run keeps about 8 cores busy. */
export const turnsFor = (cores: number): number => Math.max(1, Math.floor(cores / 8))

export interface TurnOptions {
  /** Holds one lock file per turn. */
  folder: string
  turns: number
  /** After this long it runs anyway: slow is better than never. */
  patience: number
  retryEvery: number
  print: (text: string) => void
}

type Attempt = (() => void) | 'busy' | 'unsupported'

/** Holds the lock until the returned function is called or this process ends. */
function tryLock(file: string): Promise<Attempt> {
  return new Promise((resolve) => {
    // `cat` ends when its input closes, which the system does when this process ends.
    const child = spawn('flock', ['--nonblock', file, 'sh', '-c', 'echo held; exec cat'], {
      stdio: ['pipe', 'pipe', 'ignore'],
    })
    child.on('error', () => resolve('unsupported'))
    child.on('exit', () => resolve('busy'))
    child.stdout.once('data', () => {
      // Holding a turn must not keep this process alive once its work is done.
      child.unref()
      for (const stream of [child.stdin, child.stdout]) (stream as unknown as { unref(): void }).unref()
      resolve(() => void child.stdin.end())
    })
  })
}

/** Waits for one of the turns, and returns what gives it back. */
export async function waitForTurn({ folder, turns, patience, retryEvery, print }: TurnOptions): Promise<() => void> {
  mkdirSync(folder, { recursive: true })
  const started = Date.now()
  for (let told = false; ; told = true) {
    for (let turn = 1; turn <= turns; turn++) {
      const attempt = await tryLock(join(folder, `turn-${turn}`))
      if (typeof attempt === 'function') return attempt
      if (attempt === 'unsupported') return () => {}
    }
    if (Date.now() - started >= patience) {
      print('Still no turn. Running anyway.')
      return () => {}
    }
    if (!told) print(`Waiting: ${turns} heavy check runs are already going on this computer. This starts by itself.`)
    await new Promise((resolve) => void setTimeout(resolve, retryEvery))
  }
}

let turn: Promise<unknown> | undefined

/** Waits until this process may do heavy work. It keeps its turn until it ends, so calling this again costs nothing. */
export async function takeTurn(): Promise<void> {
  if (process.env.CI || process.env[HELD]) return
  turn ??= waitForTurn({
    folder: join(tmpdir(), `command-center-turns-${userInfo().uid}`),
    turns: turnsFor(availableParallelism()),
    patience: 10 * 60_000,
    retryEvery: 1000,
    print: (text) => console.log(text),
  }).then(() => (process.env[HELD] = '1'))
  await turn
}
