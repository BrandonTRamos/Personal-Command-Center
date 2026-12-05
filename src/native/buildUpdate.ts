import type { BuildInfo } from './buildInfo'
import type { NativeUpdates } from './updates'

/** Same check interval as the Web app's Refresh banner (`src/components/UpdateBanner.tsx`). */
export const CHECK_EVERY_MS = 30 * 60_000

const COMMIT_RE = /^[0-9a-f]{40}$/
const MARKER_RE = /^([0-9a-f]{40}) [0-9a-f]{64}\r?\n?$/

/** Reads the 40-character commit from `deployed-commit.txt`, or null if the text isn't in that form. */
export function parseDeployedCommit(text: string): string | null {
  return MARKER_RE.exec(text)?.[1] ?? null
}

/** Whether this build can compare itself against production (built from `main` with a 40-char commit SHA). */
function canCheck(build: BuildInfo): boolean {
  return build.fromMain && COMMIT_RE.test(build.commit)
}

/** Whether a different commit than this build is now live on production. */
export async function hasNewerBuild(
  build: BuildInfo,
  updates: Pick<NativeUpdates, 'deployedCommit'>,
): Promise<boolean> {
  if (!canCheck(build)) return false
  let text: string
  try {
    text = (await updates.deployedCommit()).text
  } catch {
    return false
  }
  const deployed = parseDeployedCommit(text)
  return deployed !== null && deployed !== build.commit
}

/**
 * Checks for a newer production deploy on opening, on return from the background, and every 30 minutes while open.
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
  updates: Pick<NativeUpdates, 'deployedCommit'>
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
