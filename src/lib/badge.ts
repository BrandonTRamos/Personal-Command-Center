import { useEffect } from 'react'

/**
 * The number on the app icon (home-screen app on iPhone, installed app on desktop). Needs notification permission.
 * While the app is closed, the badge only changes when a notification arrives (public/push-sw.js sets it from the
 * notification's `badge`); opening the app sets the exact count.
 */
export function useAppBadge(count: number) {
  useEffect(() => {
    if (!('setAppBadge' in navigator)) return
    const update = count > 0 ? navigator.setAppBadge(count) : navigator.clearAppBadge()
    update.catch(() => {
      // Not allowed (no notification permission) or not an installed app: nothing to show.
    })
  }, [count])
}
