import { Amplify } from 'aws-amplify'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeOutputs } from '../test/fakeCognito'
import { FakeNativeBridge } from '../test/fakeNativeBridge'

let start: typeof import('./iphoneStart')
let bridgeState: typeof import('./bridgeState')
let sessionState: typeof import('./sessionState')

beforeEach(async () => {
  vi.resetModules()
  start = await import('./iphoneStart')
  bridgeState = await import('./bridgeState')
  sessionState = await import('./sessionState')
})

describe('assembleIphoneApp', () => {
  it('keeps tokens off the shared native bridge and starts reading the keychain before anything asks', async () => {
    Amplify.configure(fakeOutputs)
    const native = new FakeNativeBridge()
    let readStarted = false
    native.tokens.insteadOfRead = async () => {
      readStarted = true
      return { found: false }
    }

    const session = start.assembleIphoneApp(native.openPage(), true)

    expect(session).not.toBeNull()
    expect(sessionState.connectedIphoneSession()).toBe(session)
    expect(bridgeState.connectedBridge()).not.toBeNull()
    expect('tokens' in bridgeState.connectedBridge()!).toBe(false)
    expect(readStarted).toBe(true)
    session?.dispose()
  })

  it('connects only the non-token bridge parts when no backend is configured', () => {
    const native = new FakeNativeBridge()
    const session = start.assembleIphoneApp(native.openPage(), false)

    expect(session).toBeNull()
    expect(sessionState.connectedIphoneSession()).toBeNull()
    expect(bridgeState.connectedBridge()).not.toBeNull()
    expect('tokens' in bridgeState.connectedBridge()!).toBe(false)
  })
})
