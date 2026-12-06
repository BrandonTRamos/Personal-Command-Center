import { describe, expect, it } from 'vitest'
import { deployedCommitFromLog, resolveBuildInfo } from './buildInfo.ts'

const COMMIT = 'a'.repeat(40)
const COMMIT_B = 'b'.repeat(40)
const COMMIT_C = 'c'.repeat(40)

const logEntry = (sha: string, message: string) => `${sha}\x1f${message}`
const gitLog = (...entries: [string, string][]) => entries.map(([sha, msg]) => logEntry(sha, msg)).join('\0')

describe('resolveBuildInfo', () => {
  it('marks a GitHub Actions build on refs/heads/main as fromMain even with detached HEAD', () => {
    const info = resolveBuildInfo({
      env: { GITHUB_REF: 'refs/heads/main' },
      git: (...args) => (args[1] === '--abbrev-ref' ? 'HEAD' : COMMIT),
    })
    expect(info).toEqual({ commit: COMMIT, fromMain: true })
  })

  it('marks a GitHub Actions build on a branch or pull request as not fromMain', () => {
    expect(
      resolveBuildInfo({
        env: { GITHUB_REF: 'refs/heads/t3/iphone-update-banner' },
        git: (...args) => (args[1] === '--abbrev-ref' ? 'main' : COMMIT),
      }),
    ).toEqual({ commit: COMMIT, fromMain: false })

    expect(
      resolveBuildInfo({
        env: { GITHUB_REF: 'refs/pull/90/merge' },
        git: (...args) => (args[1] === '--abbrev-ref' ? 'HEAD' : COMMIT),
      }),
    ).toEqual({ commit: COMMIT, fromMain: false })
  })

  it('uses the local git branch when GITHUB_REF is unset', () => {
    expect(
      resolveBuildInfo({
        env: {},
        git: (...args) => (args[1] === '--abbrev-ref' ? 'main' : COMMIT),
      }),
    ).toEqual({ commit: COMMIT, fromMain: true })

    expect(
      resolveBuildInfo({
        env: {},
        git: (...args) => (args[1] === '--abbrev-ref' ? 't3/iphone-update-banner' : COMMIT),
      }),
    ).toEqual({ commit: COMMIT, fromMain: false })

    expect(
      resolveBuildInfo({
        env: {},
        git: (...args) => (args[1] === '--abbrev-ref' ? 'HEAD' : COMMIT),
      }),
    ).toEqual({ commit: COMMIT, fromMain: false })
  })

  it('falls back to GITHUB_SHA when git cannot read HEAD', () => {
    expect(
      resolveBuildInfo({
        env: { GITHUB_REF: 'refs/heads/main', GITHUB_SHA: COMMIT },
        git: () => null,
      }),
    ).toEqual({ commit: COMMIT, fromMain: true })
  })

  it('returns an empty non-main build when the commit cannot be read or is malformed', () => {
    expect(resolveBuildInfo({ env: { GITHUB_REF: 'refs/heads/main' }, git: () => null })).toEqual({ commit: '', fromMain: false })
    expect(resolveBuildInfo({ env: { GITHUB_REF: 'refs/heads/main' }, git: () => 'not-a-sha' })).toEqual({ commit: '', fromMain: false })
  })

  it('skips [skip-cd] commits on main so scheduled or manual builds embed the last deployed commit', () => {
    const info = resolveBuildInfo({
      env: { GITHUB_REF: 'refs/heads/main' },
      git: (...args) => {
        if (args[0] === 'rev-parse' && args[1] === 'HEAD') return COMMIT
        if (args[0] === 'log') {
          return gitLog(
            [COMMIT, 'Merge pull request #95 from brandontramos/docs [skip-cd]\n'],
            [COMMIT_B, 'Merge pull request #94 from brandontramos/feature\n\nBody text'],
          )
        }
        return 'HEAD'
      },
    })
    expect(info).toEqual({ commit: COMMIT_B, fromMain: true })
  })

  it('falls back to HEAD when every commit in the log ends with [skip-cd]', () => {
    const info = resolveBuildInfo({
      env: { GITHUB_REF: 'refs/heads/main' },
      git: (...args) => {
        if (args[0] === 'rev-parse' && args[1] === 'HEAD') return COMMIT
        if (args[0] === 'log') return gitLog([COMMIT, 'Docs only [skip-cd]\n'])
        return 'HEAD'
      },
    })
    expect(info).toEqual({ commit: COMMIT, fromMain: true })
  })
})

describe('deployedCommitFromLog', () => {
  it('picks HEAD when its message does not end with [skip-cd]', () => {
    expect(
      deployedCommitFromLog(
        gitLog(
          [COMMIT, 'Ship feature'],
          [COMMIT_B, 'Earlier commit'],
        ),
      ),
    ).toBe(COMMIT)
  })

  it('skips a HEAD commit whose message ends with [skip-cd]', () => {
    expect(
      deployedCommitFromLog(
        gitLog(
          [COMMIT, 'Merge pull request #91 from owner/notes [skip-cd]'],
          [COMMIT_B, 'Merge pull request #90 from owner/app'],
        ),
      ),
    ).toBe(COMMIT_B)
  })

  it('skips multiple consecutive [skip-cd] commits', () => {
    expect(
      deployedCommitFromLog(
        gitLog(
          [COMMIT, 'Notes 2 [skip-cd]'],
          [COMMIT_B, 'Notes 1 [SKIP-CD]\n'],
          [COMMIT_C, 'Actual deploy'],
        ),
      ),
    ).toBe(COMMIT_C)
  })

  it('does not skip a commit when [skip-cd] appears in the middle of the message', () => {
    expect(
      deployedCommitFromLog(
        gitLog(
          [COMMIT, 'Handle [skip-cd] in buildInfo\n\nFixes scheduled builds.'],
          [COMMIT_B, 'Earlier commit'],
        ),
      ),
    ).toBe(COMMIT)
  })

  it('skips a commit with trailing newlines after [skip-cd]', () => {
    expect(
      deployedCommitFromLog(
        gitLog(
          [COMMIT, 'Docs update [skip-cd]\r\n\n'],
          [COMMIT_B, 'Previous code deploy\n'],
        ),
      ),
    ).toBe(COMMIT_B)
  })

  it('returns null when no non-skipped commit exists', () => {
    expect(deployedCommitFromLog('')).toBeNull()
    expect(deployedCommitFromLog(gitLog([COMMIT, 'Only docs [skip-cd]\n']))).toBeNull()
  })
})
