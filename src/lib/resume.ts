import { useSyncExternalStore } from 'react'

// iOS suspends a home-screen app soon after it leaves the screen, which drops the live-update connection. Amplify
// reconnects when the app returns, but changes made in between (an agent publishing a briefing, a task added on
// another device) are never re-sent. Live queries restart whenever this count changes, which reloads them.

/** Keep live queries through short app switches; reload after more than 30 seconds away. */
const AWAY_MS = 30_000

let count = 0
let hiddenAt: number | null = null
const listeners = new Set<() => void>()

function resumed() {
  count++
  listeners.forEach((listener) => listener())
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    hiddenAt = Date.now()
  } else if (hiddenAt !== null) {
    if (Date.now() - hiddenAt > AWAY_MS) resumed()
    hiddenAt = null
  }
})

// Back from offline: anything that changed meanwhile was missed too.
window.addEventListener('online', resumed)

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Changes each time the app returns from the background or comes back online. Add it to a live query's effect deps. */
export function useResumeCount(): number {
  return useSyncExternalStore(
    subscribe,
    () => count,
    () => 0,
  )
}
