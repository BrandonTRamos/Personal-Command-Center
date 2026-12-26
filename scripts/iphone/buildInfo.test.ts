import { describe, expect, it } from 'vitest'
import { deployedCommitFromLog, resolveBuildInfo } from './buildInfo.ts'

const COMMIT = 'a'.repeat(40)
const COMMIT_B = 'b'.repeat(40)
const COMMIT_C = 'c'.repeat(40)

const logEntry = (sha: string, message: string) => `${sha}\x1f${message}`
const gitLog = (...entries: [string, string][]) => entries.map(([sha, msg]) => logEntry(sha, msg)).join('\0')

describe('resolveBuildInfo', () => {
  it('uses the previous release’s deployed commit only in a comparison, even after a notes-only release', () => {
    const git = (...args: string[]) => {
      if (args[0] === 'rev-parse') return COMMIT
      return args.includes(COMMIT_B)
        ? gitLog([COMMIT_B, 'Notes [skip-cd]'], [COMMIT_C, 'Shipped'])
        : gitLog([COMMIT, 'New code'])
    }
    const env = { GITHUB_REF: 'refs/heads/main' }
    expect(resolveBuildInfo({ git, env: { ...env, IPHONE_COMPARE_WITH: COMMIT_B } })).toEqual({
      commit: COMMIT_C,
      fromMain: true,
    })
    expect(resolveBuildInfo({ git, env })).toEqual({ commit: COMMIT, fromMain: true })
  })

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
    expect(resolveBuildInfo({ env: { GITHUB_REF: 'refs/heads/main' }, git: () => null })).toEqual({
      commit: '',
      fromMain: false,
    })
    expect(resolveBuildInfo({ env: { GITHUB_REF: 'refs/heads/main' }, git: () => 'not-a-sha' })).toEqual({
      commit: '',
      fromMain: false,
    })
  })

  const onMain = (log: string) =>
    resolveBuildInfo({
      env: { GITHUB_REF: 'refs/heads/main' },
      git: (...args) => {
        if (args[0] === 'rev-parse' && args[1] === 'HEAD') return COMMIT
        if (args[0] === 'log') return log
        return 'HEAD'
      },
    })

  it.each([
    {
      name: 'skips [skip-cd] commits on main so scheduled or manual builds embed the last deployed commit',
      log: gitLog(
        [COMMIT, 'Merge pull request #95 from brandontramos/docs [skip-cd]\n'],
        [COMMIT_B, 'Merge pull request #94 from brandontramos/feature\n\nBody text'],
      ),
      commit: COMMIT_B,
    },
    {
      name: 'falls back to HEAD when every commit in the log ends with [skip-cd]',
      log: gitLog([COMMIT, 'Docs only [skip-cd]\n']),
      commit: COMMIT,
    },
  ])('$name', ({ log, commit }) => {
    expect(onMain(log)).toEqual({ commit, fromMain: true })
  })
})

describe('deployedCommitFromLog', () => {
  it.each([
    {
      name: 'picks HEAD when its message does not end with [skip-cd]',
      log: gitLog([COMMIT, 'Ship feature'], [COMMIT_B, 'Earlier commit']),
      deployed: COMMIT,
    },
    {
      name: 'skips a HEAD commit whose message ends with [skip-cd]',
      log: gitLog(
        [COMMIT, 'Merge pull request #91 from owner/notes [skip-cd]'],
        [COMMIT_B, 'Merge pull request #90 from owner/app'],
      ),
      deployed: COMMIT_B,
    },
    {
      name: 'skips multiple consecutive [skip-cd] commits',
      log: gitLog([COMMIT, 'Notes 2 [skip-cd]'], [COMMIT_B, 'Notes 1 [SKIP-CD]\n'], [COMMIT_C, 'Actual deploy']),
      deployed: COMMIT_C,
    },
    {
      name: 'does not skip a commit when [skip-cd] appears in the middle of the message',
      log: gitLog([COMMIT, 'Handle [skip-cd] in buildInfo\n\nFixes scheduled builds.'], [COMMIT_B, 'Earlier commit']),
      deployed: COMMIT,
    },
    {
      name: 'skips a commit with trailing newlines after [skip-cd]',
      log: gitLog([COMMIT, 'Docs update [skip-cd]\r\n\n'], [COMMIT_B, 'Previous code deploy\n']),
      deployed: COMMIT_B,
    },
    { name: 'returns null for an empty log', log: '', deployed: null },
    {
      name: 'returns null when no non-skipped commit exists',
      log: gitLog([COMMIT, 'Only docs [skip-cd]\n']),
      deployed: null,
    },
  ])('$name', ({ log, deployed }) => {
    expect(deployedCommitFromLog(log)).toBe(deployed)
  })
})
