import { useEffect } from 'react'
import { markDeviceSeen } from './push'
import { recordAppleVisit } from '../native/applePush'
import { waitForBridge } from '../native/bridgeState'

/** While open, how often to record it, in case iOS suspends the app before the "leaving" update gets out. */
const MARK_EVERY_MS = 60_000

/**
 * The app icon badge counts what agents added since the app was last open on this device: new brief items, new
 * agent tasks and new briefings (badgeCount in amplify/functions/notify/plan.ts). Each notification carries that count
 * and public/push-sw.js (or Apple push on the iPhone app) shows it. This clears the badge while the app is open and
 * records the time on this device's PushDevice row, so the next count starts from here.
 */
export function useBadgeSeen() {
  useEffect(() => {
    const seen = () => {
      if (import.meta.env.MODE === 'iphone') {
        const visible = document.visibilityState === 'visible'
        void waitForBridge()
          .then(({ notifications }) => recordAppleVisit(notifications, { visible, markSeen: markDeviceSeen }))
          .catch((err) => console.error('Could not record when the app was open', err))
        return
      }
      if (document.visibilityState === 'visible' && 'clearAppBadge' in navigator) {
        navigator.clearAppBadge().catch(() => {
          // Not an installed app, or notifications not allowed: there's no badge.
        })
      }
      markDeviceSeen().catch((err) => console.error('Could not record when the app was open', err))
    }
    seen()
    // On return and on leaving (so what was seen during this visit doesn't count), and now and then while open.
    document.addEventListener('visibilitychange', seen)
    const id = setInterval(() => document.visibilityState === 'visible' && seen(), MARK_EVERY_MS)
    return () => {
      document.removeEventListener('visibilitychange', seen)
      clearInterval(id)
    }
  }, [])
}
