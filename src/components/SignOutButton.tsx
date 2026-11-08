import { signOut } from 'aws-amplify/auth'
import { useState } from 'react'
import { backendConfigured } from '../lib/backend'
import { clearBriefingCache } from '../lib/briefingCache'
import { disablePush } from '../lib/push'
import { signOutWithCleanup } from '../lib/signOutCleanup'

/** Explicit logout also removes this device's saved briefings and notification subscription. */
export function SignOutButton() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  if (!backendConfigured) return null

  const leave = async () => {
    setBusy(true)
    setError(false)
    try {
      await signOutWithCleanup({ clearPrivateData: clearBriefingCache, disablePush, signOut })
    } catch {
      setError(true)
      setBusy(false)
    }
  }

  return (
    <section className="settings-section" aria-label="Account">
      <h3>Account</h3>
      <p className="settings-hint">Signing out removes saved briefings and turns off notifications on this device.</p>
      <button type="button" className="btn danger-outline" disabled={busy} onClick={() => void leave()}>
        {busy ? 'Signing out…' : 'Sign out'}
      </button>
      {error && <p className="settings-error" role="alert">Couldn't sign out. Try again.</p>}
    </section>
  )
}
