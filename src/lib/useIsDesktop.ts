import { useSyncExternalStore } from 'react'

function mediaHook(query: string) {
  const media = window.matchMedia(query)
  const subscribe = (onChange: () => void) => {
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }
  return (): boolean =>
    useSyncExternalStore(
      subscribe,
      () => media.matches,
      () => false,
    )
}

/** True on a desktop-width window, where the sidebar layout replaces the phone one. */
export const useIsDesktop = mediaHook('(min-width: 900px)')

/** True when a list and a details panel fit side by side. */
export const useFitsPanel = mediaHook('(min-width: 1200px)')
