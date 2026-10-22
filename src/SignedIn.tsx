import { getCurrentUser } from 'aws-amplify/auth'
import { Hub } from 'aws-amplify/utils'
import { lazy, Suspense, useEffect, useState } from 'react'
import App from './App.tsx'
import { hideSplash } from './lib/splash'

const SignInScreen = lazy(() => import('./SignInScreen'))

/**
 * Shows the app when signed in, otherwise the sign-in screen. Checking the session is local and quick, and the
 * sign-in screen (the heaviest part of the bundle) is only downloaded when it's actually needed.
 */
export function SignedIn() {
  const [state, setState] = useState<'checking' | 'in' | 'out'>('checking')

  useEffect(() => {
    getCurrentUser().then(
      () => setState('in'),
      () => {
        // Nothing to load before signing in.
        hideSplash()
        setState('out')
      },
    )
    return Hub.listen('auth', ({ payload }) => {
      if (payload.event === 'signedIn') setState('in')
      if (payload.event === 'signedOut' || payload.event === 'tokenRefresh_failure') setState('out')
    })
  }, [])

  if (state === 'checking') return null
  if (state === 'in') return <App />
  return (
    <Suspense fallback={null}>
      <SignInScreen />
    </Suspense>
  )
}
