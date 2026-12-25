import type { BuildInfo } from './buildInfo'
import type { NativeUpdates } from './updates'

/** Same check interval as the Web app's Refresh banner (`src/components/UpdateBanner.tsx`). */
export const CHECK_EVERY_MS = 30 * 60_000

const COMMIT_RE = /^[0-9a-f]{40}$/
/** Whether this build can compare itself against production (built from `main` with a 40-char commit SHA). */
function canCheck(build: BuildInfo): boolean {
  return build.fromMain && COMMIT_RE.test(build.commit)
}

/** Only successful main releases have passed the Apple availability check.
 * The native release marker tracks the GitHub attempt even when Apple assigns a different build number.
 */
export async function hasNewerBuild(
  build: BuildInfo,
  updates: Pick<NativeUpdates, 'testFlightRelease'>,
): Promise<boolean> {
  if (!canCheck(build)) return false
  try {
    const { text, installed } = await updates.testFlightRelease()
    const version = /^([1-9]\d*)\.([1-9]\d*)$/.exec(installed)
    const run = JSON.parse(text).workflow_runs?.[0]
    if (!version || run?.head_branch !== 'main' || run.status !== 'completed' || run.conclusion !== 'success')
      return false
    const { run_number: number, run_attempt: attempt } = run
    const age = Date.now() - Date.parse(run.created_at)
    if (!(age >= 0 && age < 90 * 86400000)) return false
    if (![number, attempt].every((n) => Number.isSafeInteger(n) && n > 0)) return false
    return number > Number(version[1]) || (number === Number(version[1]) && attempt > Number(version[2]))
  } catch {
    return false
  }
}

/**
 * Checks for a newer confirmed TestFlight build on opening, on return from the background, and every 30 minutes while open.
 * Branch builds never check and show no banner. Returns a function that stops watching.
 */
export function watchForNewerBuild({
  build,
  updates,
  onChange,
  onReturn,
  everyMs = CHECK_EVERY_MS,
}: {
  build: BuildInfo
  updates: Pick<NativeUpdates, 'testFlightRelease'>
  onChange: (newer: boolean) => void
  onReturn: (check: () => void) => () => void
  everyMs?: number
}): () => void {
  if (!canCheck(build)) return () => {}

  let stopped = false
  let latest = 0

  const check = () => {
    const id = ++latest
    void hasNewerBuild(build, updates).then((newer) => {
      if (!stopped && id === latest) onChange(newer)
    })
  }

  check()
  const stopReturn = onReturn(check)
  const timer = setInterval(check, everyMs)

  return () => {
    stopped = true
    clearInterval(timer)
    stopReturn()
  }
}
