import { useEffect, useState } from 'react'
import { disablePush, enablePush, pushState, pushUnavailableReason, type PushState } from '../lib/push'
import { ENABLE_FAILED } from '../lib/pushRegistration'
import { BellIcon } from './Icons'

const LABEL: Record<Exclude<PushState, 'unavailable'>, string> = {
  on: 'Notifications on',
  off: 'Notifications off',
  blocked: 'Notifications blocked in settings',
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
  }, [])

  if (state === 'unavailable')
    return explainUnavailable ? <span className="settings-hint">{pushUnavailableReason()}</span> : null
  const on = state === 'on'

  const toggle = async () => {
    setBusy(true)
    setError(null)
    try {
      setState(on ? await disablePush() : await enablePush())
    } catch (err) {
      console.error('Notification setting failed', err)
      if (!on) {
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
        aria-pressed={on}
        aria-label={labelled ? undefined : LABEL[state]}
        title={LABEL[state]}
        disabled={busy || state === 'blocked'}
        onClick={() => void toggle()}
      >
        <BellIcon size={18} />
        {labelled && <span>{LABEL[state]}</span>}
      </button>
      {error && (
        <span className="notify-error" role="alert">
          {error}
        </span>
      )}
    </span>
  )
}
