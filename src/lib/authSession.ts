import { isAuthenticationFailure, isTransientAuthFailure } from './authErrors'

export type AuthState = 'checking' | 'in' | 'out'
type Callbacks = {
  currentUser: () => Promise<unknown>
  onState: (state: AuthState) => void
  onAuthenticated: () => void
  onUnauthenticated: () => void
}

/** Prevents stale startup/resume checks from overriding a newer authentication event. */
export function createAuthSession(callbacks: Callbacks) {
  let revision = 0
  let disposed = false
  const enter = () => {
    revision += 1
    callbacks.onAuthenticated()
    callbacks.onState('in')
  }
  const leave = () => {
    revision += 1
    callbacks.onUnauthenticated()
    callbacks.onState('out')
  }
  return {
    async check() {
      const checking = ++revision
      try {
        await callbacks.currentUser()
        if (!disposed && checking === revision) enter()
      } catch (error) {
        if (disposed || checking !== revision) return
        if (isAuthenticationFailure(error)) leave()
        // Amplify retains its tokens on transient refresh failures. Keep offline access until a
        // successful retry or a definitive authentication failure, including after an offline launch.
        else if (isTransientAuthFailure(error)) enter()
        else callbacks.onState('out')
      }
    },
    event(event: string, error?: unknown) {
      if (disposed) return
      if (event === 'signedIn') enter()
      if (event === 'signedOut' || (event === 'tokenRefresh_failure' && isAuthenticationFailure(error))) leave()
    },
    dispose() {
      disposed = true
      revision += 1
    },
  }
}
