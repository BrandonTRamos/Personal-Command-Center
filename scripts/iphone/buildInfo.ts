import { execFileSync } from 'node:child_process'

export interface BuildInfo {
  readonly commit: string
  readonly fromMain: boolean
}

const COMMIT_RE = /^[0-9a-f]{40}$/
const SKIP_CD_RE = /\[skip-cd\]$/i

/**
 * Picks the first commit from `git log --first-parent -z --format=%H%x1f%B` whose message does not end with
 * `[skip-cd]` (matching Amplify and `iphone-push.yml`, ignoring trailing line ends). Returns `null` if none found.
 */
export function deployedCommitFromLog(log: string): string | null {
  for (const record of log.split('\0')) {
    const sep = record.indexOf('\x1f')
    if (sep === -1) continue
    const sha = record.slice(0, sep).trim()
    if (!COMMIT_RE.test(sha)) continue
    const message = record.slice(sep + 1).replace(/[\r\n]+$/, '')
    if (!SKIP_CD_RE.test(message)) return sha
  }
  return null
}

/**
 * Resolves the iPhone build's deployed commit SHA and whether it was built from `main`.
 * Walks first-parent history to skip `[skip-cd]` notes-only commits (which Amplify never deploys), falling back to
 * `HEAD`. GitHub Actions checks out a detached HEAD, so `GITHUB_REF` is checked before `git rev-parse --abbrev-ref HEAD`.
 */
export function resolveBuildInfo({
  env,
  git,
}: {
  env: Record<string, string | undefined>
  git: (...args: string[]) => string | null
}): BuildInfo {
  const head = (git('rev-parse', 'HEAD') ?? env.GITHUB_SHA ?? '').trim()
  if (!COMMIT_RE.test(head)) return { commit: '', fromMain: false }
  const fromMain = env.GITHUB_REF
    ? env.GITHUB_REF === 'refs/heads/main'
    : git('rev-parse', '--abbrev-ref', 'HEAD')?.trim() === 'main'
  // Only the disposable comparison build reuses the last release's identity.
  // Changing it would give unchanged JavaScript (and its importers) new filenames.
  const previous = env.IPHONE_COMPARE_WITH
  const ref = fromMain && previous && COMMIT_RE.test(previous) ? previous : head
  const log = git('log', '--first-parent', '-z', '--format=%H%x1f%B', '-n', '100', ref)
  const commit = (log ? deployedCommitFromLog(log) : null) ?? ref
  return { commit, fromMain }
}

/** Reads the current checkout's commit and branch for `vite.config.ts` in `iphone` mode. */
export function readBuildInfo(cwd = process.cwd()): BuildInfo {
  return resolveBuildInfo({
    env: process.env,
    git: (...args) => {
      try {
        return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' })
      } catch {
        return null
      }
    },
  })
}
