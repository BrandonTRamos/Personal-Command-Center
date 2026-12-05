import { useEffect, useState, useSyncExternalStore } from 'react'
import { connectedBridge, onNativeChange } from '../native/bridgeState'
import { currentBuild } from '../native/buildInfo'
import { watchForNewerBuild } from '../native/buildUpdate'

function onDocumentVisible(check: () => void): () => void {
  const listener = () => {
    if (document.visibilityState === 'visible') check()
  }
  document.addEventListener('visibilitychange', listener)
  return () => document.removeEventListener('visibilitychange', listener)
}

/**
 * "A newer version is ready" banner for the iPhone app, in the Refresh banner's place (`src/components/UpdateBanner.tsx`).
 * Checks production's `deployed-commit.txt` through the native bridge on opening, on return from the background, and
 * every 30 minutes while open; tapping opens TestFlight.
 *
 * Nothing runs when this module loads and it imports no shared app module, so the Web app's build drops it completely
 * and stays byte for byte the same (`docs/iphone/README.md`, "The web build").
 */
export function BuildBanner() {
  const bridge = useSyncExternalStore(onNativeChange, connectedBridge)
  const [newer, setNewer] = useState(false)

  useEffect(() => {
    if (!bridge) return
    return watchForNewerBuild({
      build: currentBuild(),
      updates: bridge.updates,
      onChange: setNewer,
      onReturn: onDocumentVisible,
    })
  }, [bridge])

  if (!newer || !bridge) return null
  return (
    <div className="update-banner" role="status">
      <span>A newer version is ready.</span>
      <button type="button" onClick={() => void bridge.updates.openTestFlight().catch(() => {})}>
        Open TestFlight
      </button>
    </div>
  )
}
