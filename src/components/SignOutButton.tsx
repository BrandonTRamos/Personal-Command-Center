import { signOut } from 'aws-amplify/auth'
import { useState } from 'react'
import { backendConfigured } from '../lib/backend'
import { clearBriefingCache } from '../lib/briefingCache'
import { clearDataCache } from '../lib/dataCache'
import { disablePush } from '../lib/push'
import { signOutWithCleanup } from '../lib/signOutCleanup'
import { connectedIphoneSession } from '../native/sessionState'

const clearPrivateData = async () => {
  clearDataCache()
  await clearBriefingCache()
}

/** Explicit logout also removes this device's saved briefings, tasks, brief and events, and its notification subscription. */
export function SignOutButton() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  if (!backendConfigured) return null

  const leave = async () => {
    setBusy(true)
    setError(false)
    try {
      if (import.meta.env.MODE === 'iphone') {
        const session = connectedIphoneSession()
        if (session) await session.signOut({ clearPrivateData, disablePush })
        else await signOutWithCleanup({ clearPrivateData, disablePush, signOut })
      } else {
        await signOutWithCleanup({ clearPrivateData, disablePush, signOut })
      }
    } catch {
      setError(true)
      setBusy(false)
    }
  }

  return (
    <section className="settings-section" aria-label="Account">
      <h3>Account</h3>
      <p className="settings-hint">
        Signing out removes saved briefings, tasks and calendar events and turns off notifications on this device.
      </p>
      <button type="button" className="btn danger-outline" disabled={busy} onClick={() => void leave()}>
        {busy ? 'Signing out…' : 'Sign out'}
      </button>
      {error && (
        <p className="settings-error" role="alert">
          Couldn't sign out. Try again.
        </p>
      )}
    </section>
  )
}
