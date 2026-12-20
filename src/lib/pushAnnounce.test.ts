import { describe, expect, it } from 'vitest'
import { followPushState, pushAnnouncer } from './pushAnnounce'
import type { PushState } from './pushRegistration'

describe('pushAnnouncer', () => {
  it('tells every listener until it stops listening', () => {
    const push = pushAnnouncer()
    const heard: PushState[] = []
    const stop = push.listen((s) => heard.push(s))
    push.announce('on')
    stop()
    push.announce('off')
    expect(heard).toEqual(['on'])
  })

  it('drops a check result when something newer was announced since the check started', () => {
    const push = pushAnnouncer()
    const heard: PushState[] = []
    push.listen((s) => heard.push(s))
    const slow = push.mark()
    const fast = push.mark()
    push.announceUnlessNewer(fast, 'unverified')
    push.announceUnlessNewer(slow, 'off')
    expect(heard).toEqual(['unverified'])
  })
})

describe('followPushState', () => {
  const deferred = () => {
    let resolve!: (s: PushState) => void
    let reject!: (err: unknown) => void
    const promise = new Promise<PushState>((res, rej) => {
      resolve = res
      reject = rej
    })
    return { promise, resolve, reject }
  }

  it('shows the check, then what is announced', async () => {
    const push = pushAnnouncer()
    const check = deferred()
    const shown: PushState[] = []
    followPushState(
      () => check.promise,
      push.listen,
      (s) => shown.push(s),
    )
    check.resolve('off')
    await check.promise
    push.announce('on')
    expect(shown).toEqual(['off', 'on'])
  })

  it('ignores a slower check once the toggle has announced something newer', async () => {
    const push = pushAnnouncer()
    const check = deferred()
    const shown: PushState[] = []
    followPushState(
      () => check.promise,
      push.listen,
      (s) => shown.push(s),
    )
    push.announce('on')
    check.resolve('off')
    await check.promise
    expect(shown).toEqual(['on'])
  })

  it('says unable to verify when the check fails, and nothing once stopped', async () => {
    const push = pushAnnouncer()
    const failing = deferred()
    const shown: PushState[] = []
    const stopFirst = followPushState(
      () => failing.promise,
      push.listen,
      (s) => shown.push(s),
    )
    failing.reject(new Error('offline'))
    await failing.promise.catch(() => undefined)
    await Promise.resolve()
    expect(shown).toEqual(['unverified'])
    stopFirst()

    const late = deferred()
    const stop = followPushState(
      () => late.promise,
      push.listen,
      (s) => shown.push(s),
    )
    stop()
    late.resolve('on')
    await late.promise
    push.announce('off')
    expect(shown).toEqual(['unverified'])
  })
})
