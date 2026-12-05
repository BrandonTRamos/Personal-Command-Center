import { execFileSync } from 'node:child_process'

export interface BuildInfo {
  readonly commit: string
  readonly fromMain: boolean
}

const COMMIT_RE = /^[0-9a-f]{40}$/

/**
 * Resolves the iPhone build's commit SHA and whether it was built from `main`.
 * GitHub Actions checks out a detached HEAD, so `GITHUB_REF` is checked before `git rev-parse --abbrev-ref HEAD`.
 */
export function resolveBuildInfo({
  env,
  git,
}: {
  env: Record<string, string | undefined>
  git: (...args: string[]) => string | null
}): BuildInfo {
  const commit = (git('rev-parse', 'HEAD') ?? env.GITHUB_SHA ?? '').trim()
  if (!COMMIT_RE.test(commit)) return { commit: '', fromMain: false }
  const fromMain = env.GITHUB_REF ? env.GITHUB_REF === 'refs/heads/main' : git('rev-parse', '--abbrev-ref', 'HEAD')?.trim() === 'main'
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
