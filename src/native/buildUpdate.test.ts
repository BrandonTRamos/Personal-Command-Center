import { afterEach, describe, expect, it, vi } from 'vitest'
import { FakeNativeBridge } from '../test/fakeNativeBridge'
import { CHECK_EVERY_MS, hasNewerBuild, watchForNewerBuild } from './buildUpdate'

const COMMIT_A = 'a'.repeat(40)
const COMMIT_B = 'b'.repeat(40)
const marker = (commit: string, overrides = {}) =>
  JSON.stringify({
    workflow_runs: [
      {
        head_branch: 'main',
        status: 'completed',
        conclusion: 'success',
        created_at: new Date().toISOString(),
        run_number: commit === COMMIT_A ? 80 : 81,
        run_attempt: 2,
        ...overrides,
      },
    ],
  })

afterEach(() => {
  vi.useRealTimers()
})

describe('hasNewerBuild', () => {
  it('returns false when the installed build matches', async () => {
    const native = new FakeNativeBridge()
    native.updates.marker = marker(COMMIT_A)
    const bridge = native.openPage()

    expect(await hasNewerBuild({ commit: COMMIT_A, fromMain: true }, bridge.updates)).toBe(false)
    expect(native.updates.checks).toBe(1)
  })

  it('returns true when a newer release is confirmed', async () => {
    const native = new FakeNativeBridge()
    native.updates.marker = marker(COMMIT_B)
    const bridge = native.openPage()

    expect(await hasNewerBuild({ commit: COMMIT_A, fromMain: true }, bridge.updates)).toBe(true)
  })

  it('compares retry numbers numerically and ignores invalid installed versions', async () => {
    const build = { commit: COMMIT_A, fromMain: true }
    const check = (installed: string) =>
      hasNewerBuild(build, {
        testFlightRelease: async () => ({ installed, text: marker(COMMIT_A, { run_attempt: 10 }) }),
      })
    expect(await check('80.9')).toBe(true)
    expect(await check('80.11')).toBe(false)
    expect(await check('')).toBe(false)
  })

  it('returns false when the check fails (offline or unavailable)', async () => {
    const native = new FakeNativeBridge()
    native.updates.marker = new Error('The Internet connection appears to be offline.')
    const bridge = native.openPage()

    expect(await hasNewerBuild({ commit: COMMIT_A, fromMain: true }, bridge.updates)).toBe(false)
  })

  it('returns false when the release response is not understood', async () => {
    const native = new FakeNativeBridge()
    const bridge = native.openPage()
    const malformed = [
      '',
      '<html><body>Not found</body></html>',
      marker(COMMIT_B, { conclusion: 'failure' }),
      marker(COMMIT_B, { status: 'in_progress' }),
      marker(COMMIT_B, { head_branch: 't3/test' }),
      marker(COMMIT_B, { created_at: '2000-01-01' }),
      marker(COMMIT_B, { run_number: '81' }),
      marker(COMMIT_A, { run_attempt: 1 }),
      marker(COMMIT_A, { run_number: 79, run_attempt: 10 }),
      ' {"workflow_runs":[]}',
    ]
    for (const bad of malformed) {
      native.updates.marker = bad
      expect(await hasNewerBuild({ commit: COMMIT_A, fromMain: true }, bridge.updates), bad).toBe(false)
    }
  })

  it('returns false without checking when built from a branch or without a valid commit', async () => {
    const native = new FakeNativeBridge()
    native.updates.marker = marker(COMMIT_B)
    const bridge = native.openPage()

    expect(await hasNewerBuild({ commit: COMMIT_A, fromMain: false }, bridge.updates)).toBe(false)
    expect(await hasNewerBuild({ commit: '', fromMain: true }, bridge.updates)).toBe(false)
    expect(await hasNewerBuild({ commit: 'not-a-sha', fromMain: true }, bridge.updates)).toBe(false)
    expect(native.updates.checks).toBe(0)
  })
})

describe('watchForNewerBuild', () => {
  it('checks on opening, on return from background, and every 30 minutes while open', async () => {
    vi.useFakeTimers()
    const native = new FakeNativeBridge()
    native.updates.marker = marker(COMMIT_A)
    const bridge = native.openPage()

    let triggerReturn = () => {}
    let unsubscribed = false
    const states: boolean[] = []

    const stop = watchForNewerBuild({
      build: { commit: COMMIT_A, fromMain: true },
      updates: bridge.updates,
      onChange: (newer) => states.push(newer),
      onReturn: (check) => {
        triggerReturn = check
        return () => {
          unsubscribed = true
        }
      },
    })

    // 1. Opening
    await vi.advanceTimersByTimeAsync(0)
    expect(native.updates.checks).toBe(1)
    expect(states).toEqual([false])

    // 2. Return from background after a release
    native.updates.marker = marker(COMMIT_B)
    triggerReturn()
    await vi.advanceTimersByTimeAsync(0)
    expect(native.updates.checks).toBe(2)
    expect(states).toEqual([false, true])

    // 3. Every 30 minutes while open (e.g. goes offline -> hides banner)
    native.updates.marker = null
    expect(CHECK_EVERY_MS).toBe(30 * 60_000)
    await vi.advanceTimersByTimeAsync(CHECK_EVERY_MS)
    expect(native.updates.checks).toBe(3)
    expect(states).toEqual([false, true, false])

    // Cleanup stops further interval checks and unsubscribes return listener
    stop()
    expect(unsubscribed).toBe(true)
    await vi.advanceTimersByTimeAsync(CHECK_EVERY_MS * 2)
    expect(native.updates.checks).toBe(3)
  })

  it('does not check or schedule anything on a branch build', async () => {
    vi.useFakeTimers()
    const native = new FakeNativeBridge()
    native.updates.marker = marker(COMMIT_B)
    const bridge = native.openPage()
    const onReturn = vi.fn(() => () => {})
    const onChange = vi.fn()

    const stop = watchForNewerBuild({
      build: { commit: COMMIT_A, fromMain: false },
      updates: bridge.updates,
      onChange,
      onReturn,
    })

    await vi.advanceTimersByTimeAsync(CHECK_EVERY_MS * 2)
    stop()
    expect(native.updates.checks).toBe(0)
    expect(onReturn).not.toHaveBeenCalled()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('ignores an older slow check that finishes after a newer check', async () => {
    const native = new FakeNativeBridge()
    const bridge = native.openPage()
    const pending: Array<(result: { text: string; installed: string }) => void> = []
    native.updates.onCheck = () => new Promise((resolve) => pending.push(resolve))

    let triggerReturn = () => {}
    const states: boolean[] = []
    const stop = watchForNewerBuild({
      build: { commit: COMMIT_A, fromMain: true },
      updates: bridge.updates,
      onChange: (newer) => states.push(newer),
      onReturn: (check) => {
        triggerReturn = check
        return () => {}
      },
    })

    const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

    // First check (opening) is in flight; second check (return) starts and finishes first.
    triggerReturn()
    expect(pending).toHaveLength(2)
    pending[1]({ installed: '80.2', text: marker(COMMIT_B) })
    await settle()
    expect(states).toEqual([true])

    // Older first check resolves late with COMMIT_A; must not overwrite the newer result.
    pending[0]({ installed: '80.2', text: marker(COMMIT_A) })
    await settle()
    expect(states).toEqual([true])

    stop()
  })
})
