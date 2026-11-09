import { getCurrentUser } from 'aws-amplify/auth'
import { Hub } from 'aws-amplify/utils'
import { lazy, Suspense, useEffect, useState } from 'react'
import App from './App.tsx'
import { hideSplash } from './lib/splash'
import { createAuthSession, type AuthState } from './lib/authSession'
import { clearBriefingCache, resumeBriefingCache } from './lib/briefingCache'
import { clearDataCache, resumeDataCache } from './lib/dataCache'
import { clearLocalPush } from './lib/push'

const SignInScreen = lazy(() => import('./SignInScreen'))

/**
 * Shows the app when signed in, otherwise the sign-in screen. Checking the session is local and quick, and the
 * sign-in screen (the heaviest part of the bundle) is only downloaded when it's actually needed.
 */
export function SignedIn() {
  const [state, setState] = useState<AuthState>('checking')

  useEffect(() => {
    const session = createAuthSession({
      currentUser: getCurrentUser,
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
    const check = () => { void session.check() }
    const visible = () => { if (document.visibilityState === 'visible') check() }
    // Cognito credentials are shared across tabs; notice another tab removing its last signed-in user.
    const storage = (event: StorageEvent) => {
      if (event.key === null || (event.key.startsWith('CognitoIdentityServiceProvider.') && event.key.endsWith('.LastAuthUser') && event.newValue === null)) check()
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
  return (
    <Suspense fallback={null}>
      <SignInScreen />
    </Suspense>
  )
}
