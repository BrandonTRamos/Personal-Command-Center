import { afterEach, describe, expect, it, vi } from 'vitest'
import { FakeNativeBridge } from '../test/fakeNativeBridge'
import { CHECK_EVERY_MS, hasNewerBuild, watchForNewerBuild } from './buildUpdate'

const COMMIT_A = 'a'.repeat(40)
const COMMIT_B = 'b'.repeat(40)
const PAGE_HASH = '0'.repeat(64)
const marker = (commit: string) => `${commit} ${PAGE_HASH}\n`

afterEach(() => {
  vi.useRealTimers()
})

describe('hasNewerBuild', () => {
  it('returns false when the live deploy matches this build', async () => {
    const native = new FakeNativeBridge()
    native.updates.marker = marker(COMMIT_A)
    const bridge = native.openPage()

    expect(await hasNewerBuild({ commit: COMMIT_A, fromMain: true }, bridge.updates)).toBe(false)
    expect(native.updates.checks).toBe(1)
  })

  it('returns true when a different commit is deployed', async () => {
    const native = new FakeNativeBridge()
    native.updates.marker = marker(COMMIT_B)
    const bridge = native.openPage()

    expect(await hasNewerBuild({ commit: COMMIT_A, fromMain: true }, bridge.updates)).toBe(true)
  })

  it('returns false when the check fails (offline or unavailable)', async () => {
    const native = new FakeNativeBridge()
    native.updates.marker = new Error('The Internet connection appears to be offline.')
    const bridge = native.openPage()

    expect(await hasNewerBuild({ commit: COMMIT_A, fromMain: true }, bridge.updates)).toBe(false)
  })

  it('returns false when deployed-commit.txt is not understood', async () => {
    const native = new FakeNativeBridge()
    const bridge = native.openPage()
    const malformed = [
      '',
      '<html><body>Not found</body></html>',
      `${COMMIT_B}\n`,
      `${COMMIT_B} short\n`,
      `${'B'.repeat(40)} ${PAGE_HASH}\n`,
      `${COMMIT_B} ${PAGE_HASH}\nextra line\n`,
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

    // 2. Return from background after a deploy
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
    const pending: Array<(result: { text: string }) => void> = []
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
    pending[1]({ text: marker(COMMIT_B) })
    await settle()
    expect(states).toEqual([true])

    // Older first check resolves late with COMMIT_A; must not overwrite the newer result.
    pending[0]({ text: marker(COMMIT_A) })
    await settle()
    expect(states).toEqual([true])

    stop()
  })
})
