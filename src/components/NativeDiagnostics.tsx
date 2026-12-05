import { useEffect, useState, useSyncExternalStore } from 'react'
import { connectedBridge, lastNotificationTap, onNativeChange } from '../native/bridgeState'
import { askToNotify, badgeClearedWords, briefingCacheWords, currentPermission, permissionLine, tapLine, type Asked } from '../native/diagnostics'
import type { Permission } from '../native/notifications'
import { CopyField } from './SettingsSheet'

/**
 * The iPhone app's diagnostics row in Settings, for the test push and the gate (tickets 05 and 06). Rendered only in
 * the iPhone app, behind `import.meta.env.MODE === 'iphone'` in `SettingsSheet.tsx`. Ticket 07 removes it.
 *
 * Nothing runs when this module loads, and it imports no native code (`main.tsx` connects the bridge), so the Web
 * app's build leaves all of this out and stays byte for byte the same (docs/iphone/README.md, "The web build").
 */
export function NativeDiagnostics() {
  const bridge = useSyncExternalStore(onNativeChange, connectedBridge)
  const tap = useSyncExternalStore(onNativeChange, lastNotificationTap)
  const [permission, setPermission] = useState<Permission | null>(null)
  const [asked, setAsked] = useState<Asked | null>(null)
  const [busy, setBusy] = useState(false)
  const [cache, setCache] = useState('Checking…')
  const [badge, setBadge] = useState('')

  useEffect(() => {
    let live = true
    void briefingCacheWords(typeof caches === 'undefined' ? undefined : caches).then((words) => live && setCache(words))
    return () => void (live = false)
  }, [])

  useEffect(() => {
    let live = true
    if (bridge) void currentPermission(bridge.notifications).then((answer) => live && setPermission(answer))
    return () => void (live = false)
  }, [bridge])

  const ask = async () => {
    if (!bridge) return
    setBusy(true)
    const result = await askToNotify(bridge.notifications, permission)
    setAsked(result)
    setPermission(result.permission)
    setBusy(false)
  }

  const clearBadge = () => bridge && badgeClearedWords(bridge.notifications).then(setBadge)

  return (
    <section className="settings-section" aria-label="iPhone app diagnostics">
      <h3>iPhone app diagnostics</h3>
      <p className="settings-hint">For trying Apple push by hand. This goes once notifications are built.</p>
      <div className="settings-row">
        <div>
          <div className="settings-label">Notifications</div>
          <div className="settings-hint">{permissionLine(permission)}</div>
        </div>
        <button type="button" className="btn" disabled={!bridge || busy} onClick={() => void ask()}>
          {busy ? 'Asking…' : 'Ask to notify'}
        </button>
      </div>
      {asked?.address && <CopyField label="Apple push address" value={asked.address} />}
      {asked?.error && <p className="settings-error">{asked.error}</p>}
      <div className="settings-row">
        <div>
          <div className="settings-label">Last tap</div>
          <div className="settings-hint">{tapLine(tap)}</div>
        </div>
      </div>
      <div className="settings-row">
        <div>
          <div className="settings-label">Icon badge</div>
          {badge && <div className="settings-hint">{badge}</div>}
        </div>
        <button type="button" className="btn" disabled={!bridge} onClick={() => void clearBadge()}>
          Clear badge
        </button>
      </div>
      <div className="settings-row">
        <div>
          <div className="settings-label">Browser cache for saved briefings</div>
          <div className="settings-hint">{cache}</div>
        </div>
      </div>
    </section>
  )
}
