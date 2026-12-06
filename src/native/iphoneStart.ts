import { cognitoUserPoolsTokenProvider } from 'aws-amplify/auth/cognito'
import type { NativeBridge } from './bridge'
import { connectNativeBridge } from './bridgeState'
import { capacitorBridge } from './capacitorBridge'
import { createIphoneSession, type IphoneSession } from './iphoneSession'
import { connectIphoneSession } from './sessionState'

/**
 * Connects the iPhone app's native bridge and keychain-backed sign-in before `<SignedIn />` mounts. Takes `tokens` out
 * of the bridge before handing the rest to `bridgeState.ts`, so only `iphoneSession.ts` can reach it.
 *
 * `Amplify.configure` must already have run (and must not run again, as it resets token storage back to `localStorage`).
 */
export function assembleIphoneApp(bridge: NativeBridge, backendConfigured: boolean): IphoneSession | null {
  const { tokens, ...rest } = bridge
  connectNativeBridge(rest)
  if (!backendConfigured) return null
  const session = createIphoneSession(tokens, {
    onRecovered: () => {
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('online'))
    },
  })
  cognitoUserPoolsTokenProvider.setKeyValueStorage(session.storage)
  connectIphoneSession(session)
  // Start reading the keychain immediately; `<SignedIn />` awaits this same read before asking Amplify anything.
  void session.open()
  return session
}

/** Entry point loaded by `main.tsx` behind a literal `import.meta.env.MODE === 'iphone'` check. */
export function startIphoneApp(backendConfigured: boolean): IphoneSession | null {
  return assembleIphoneApp(capacitorBridge(), backendConfigured)
}
