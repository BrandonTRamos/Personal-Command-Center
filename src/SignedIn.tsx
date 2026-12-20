import { getCurrentUser } from 'aws-amplify/auth'
import { Hub } from 'aws-amplify/utils'
import { useEffect, useState } from 'react'
import App from './App.tsx'
import { hideSplash } from './lib/splash'
import { createAuthSession, type AuthState } from './lib/authSession'
import { clearBriefingCache, resumeBriefingCache } from './lib/briefingCache'
import { clearDataCache, resumeDataCache } from './lib/dataCache'
import { clearLocalPush } from './lib/push'
import type { SignInLoad } from './lib/signInLoad'
import { loadSignInScreen } from './lib/signInRecovery'
import { connectedIphoneSession } from './native/sessionState'

/**
 * Shows the app when signed in, otherwise the sign-in screen. Checking the session is local and quick, and the
 * sign-in screen (the heaviest part of the bundle) is only downloaded when it's actually needed.
 */
export function SignedIn() {
  const [state, setState] = useState<AuthState>('checking')

  useEffect(() => {
    const session = createAuthSession({
      currentUser:
        import.meta.env.MODE === 'iphone'
          ? () => connectedIphoneSession()?.currentUser() ?? getCurrentUser()
          : getCurrentUser,
      onState: (next) => {
        if (next === 'out') hideSplash()
        setState(next)
      },
      onAuthenticated: () => {
        resumeBriefingCache()
        resumeDataCache()
      },
      onUnauthenticated: () => {
        // App unmounting drops all screen state; these invalidate asynchronous work and saved copies.
        void clearBriefingCache()
        clearDataCache()
        void clearLocalPush()
      },
    })
    const unlisten = Hub.listen('auth', ({ payload }) => {
      session.event(payload.event, payload.event === 'tokenRefresh_failure' ? payload.data?.error : undefined)
    })
    const check = () => {
      void session.check()
    }
    const visible = () => {
      if (document.visibilityState === 'visible') check()
    }
    // Cognito credentials are shared across tabs; notice another tab removing its last signed-in user.
    const storage = (event: StorageEvent) => {
      if (
        event.key === null ||
        (event.key.startsWith('CognitoIdentityServiceProvider.') &&
          event.key.endsWith('.LastAuthUser') &&
          event.newValue === null)
      )
        check()
    }
    window.addEventListener('online', check)
    window.addEventListener('storage', storage)
    document.addEventListener('visibilitychange', visible)
    check()
    return () => {
      session.dispose()
      unlisten()
      window.removeEventListener('online', check)
      window.removeEventListener('storage', storage)
      document.removeEventListener('visibilitychange', visible)
    }
  }, [])

  if (state === 'checking') return null
  if (state === 'in') return <App />
  return <SignInLoader />
}

type Loaded = { attempt: number; result: SignInLoad<typeof import('./SignInScreen')> }

/**
 * Loads the sign-in screen (left out of the offline files). If its file is gone after a deploy, loadSignInScreen
 * switches to the new version and reloads, once; otherwise, or offline, a message with Try again instead of a blank page.
 */
function SignInLoader() {
  const [attempt, setAttempt] = useState(0)
  const [loaded, setLoaded] = useState<Loaded | null>(null)

  useEffect(() => {
    let live = true
    void loadSignInScreen().then((result) => {
      if (live) setLoaded({ attempt, result })
    })
    return () => {
      live = false
    }
  }, [attempt])

  const result = loaded?.attempt === attempt ? loaded.result : null
  if (result?.status === 'loaded') {
    const { default: SignInScreen } = result.module
    return <SignInScreen />
  }
  if (result?.status !== 'failed') return null
  return (
    <main className="signin-unavailable" role="alert">
      <h1>Couldn't load the sign-in screen</h1>
      <p>Check your connection and try again.</p>
      <button type="button" className="btn primary" onClick={() => setAttempt((n) => n + 1)}>
        Try again
      </button>
    </main>
  )
}
