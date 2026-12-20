import { useEffect, useState } from 'react'
import {
  disablePush,
  enablePush,
  onPushStateChange,
  pushState,
  pushUnavailableReason,
  type PushState,
} from '../lib/push'
import { ENABLE_FAILED } from '../lib/pushRegistration'
import { BellIcon } from './Icons'

const LABEL: Record<Exclude<PushState, 'unavailable'>, string> = {
  on: 'Notifications on',
  off: 'Notifications off',
  blocked: import.meta.env.MODE === 'iphone' ? 'Notifications blocked' : 'Notifications blocked in settings',
  unverified: 'Unable to verify notifications',
}

/**
 * Turns push notifications (morning brief, event reminders) on or off for this device. Hidden where push isn't
 * possible, e.g. Safari on iPhone before the app is added to the home screen.
 */
export function NotifyToggle({
  labelled,
  className,
  explainUnavailable,
}: {
  labelled?: boolean
  className?: string
  /** Say why it's unavailable instead of rendering nothing. */
  explainUnavailable?: boolean
}) {
  const [state, setState] = useState<PushState>('unavailable')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void pushState().then(setState)
    // While Settings is open, the app-open update can confirm this device, register it again, find it can't, or fail
    // to reach the server (Unable to verify, until a later check succeeds).
    return onPushStateChange((next) => {
      setState(next)
      if (next === 'on') setError(null)
    })
  }, [])

  if (state === 'unavailable')
    return explainUnavailable ? <span className="settings-hint">{pushUnavailableReason()}</span> : null
  const on = state === 'on'

  const toggle = async () => {
    setBusy(true)
    setError(null)
    try {
      // Unverified: tapping checks with the server again; it never turns anything on or off.
      if (state === 'unverified') setState(await pushState())
      else setState(on ? await disablePush() : await enablePush())
    } catch (err) {
      console.error('Notification setting failed', err)
      if (state === 'off') {
        // enablePush removed the half-made subscription, so this device is off.
        setState('off')
        setError(ENABLE_FAILED)
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <span className="notify-control">
      <button
        type="button"
        className={`notify-toggle ${labelled ? 'labelled' : ''} ${className ?? ''}`}
        aria-pressed={state === 'unverified' ? 'mixed' : on}
        aria-label={labelled ? undefined : LABEL[state]}
        title={state === 'unverified' ? `${LABEL[state]}. Tap to check again.` : LABEL[state]}
        disabled={busy || state === 'blocked'}
        onClick={() => void toggle()}
      >
        <BellIcon size={18} />
        {labelled && <span>{LABEL[state]}</span>}
      </button>
      {import.meta.env.MODE === 'iphone' ? (
        state === 'blocked' ? (
          <span className="settings-hint">Allow notifications for Command in the iPhone's Settings.</span>
        ) : (
          error && (
            <span className="notify-error" role="alert">
              {error}
            </span>
          )
        )
      ) : (
        error && (
          <span className="notify-error" role="alert">
            {error}
          </span>
        )
      )}
    </span>
  )
}
