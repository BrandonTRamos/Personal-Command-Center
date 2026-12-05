import { describe, expect, it } from 'vitest'
import { resolveBuildInfo } from './buildInfo.ts'

const COMMIT = 'a'.repeat(40)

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
})
