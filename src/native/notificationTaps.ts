import { useEffect, useRef } from 'react'
import { targetIn, type NotificationTarget } from '../lib/openFromNotification'
import { connectedBridge, waitForBridge } from './bridgeState'
import { followTaps, type NativeNotifications } from './notifications'

/** Synthetic origin for resolving relative notification paths (`/?note=…`, etc.) through `targetIn`. */
const NATIVE_ORIGIN = 'https://command-center.invalid'

/**
 * Hands `onOpen` the screen a notification tap is about: first the tap that opened the app (once), then each tap while
 * the app is open. Addresses that name no known screen do nothing. Returns a function that stops listening.
 */
export function followNotificationTargets(
  notifications: NativeNotifications,
  onOpen: (target: NotificationTarget) => void,
): () => void {
  return followTaps(notifications, (url) => {
    if (!url.startsWith('/') || url.startsWith('//')) return
    const target = targetIn(url, NATIVE_ORIGIN)
    if (target) onOpen(target)
  })
}

/**
 * Calls `onOpen` when a notification opened the iPhone app (once) or is tapped while it's open, without reloading.
 * Keeps no side effects on load so the Web app's build drops it cleanly.
 */
export function useNativeOpenFromNotification(onOpen: (target: NotificationTarget) => void) {
  const latest = useRef(onOpen)
  useEffect(() => {
    latest.current = onOpen
  })

  useEffect(() => {
    const open = (target: NotificationTarget) => latest.current(target)
    const bridge = connectedBridge()
    if (bridge) return followNotificationTargets(bridge.notifications, open)
    let stopped = false
    let stop = () => {}
    void waitForBridge().then(({ notifications }) => {
      if (!stopped) stop = followNotificationTargets(notifications, open)
    })
    return () => {
      stopped = true
      stop()
    }
  }, [])
}
