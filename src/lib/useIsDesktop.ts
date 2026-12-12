import { useSyncExternalStore } from 'react'

const desktop = window.matchMedia('(min-width: 900px)')

function subscribe(onChange: () => void) {
  desktop.addEventListener('change', onChange)
  return () => desktop.removeEventListener('change', onChange)
}

/** True on a desktop-width window, where the sidebar layout replaces the phone one. */
export function useIsDesktop(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => desktop.matches,
    () => false,
  )
}
