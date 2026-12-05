import type { AppNativeBridge } from './bridge'
import { followTaps } from './diagnostics'

/**
 * Holds the native bridge the iPhone app is running with, connected as the app starts (never in the Web app), and the
 * last notification tap's address. The bridge's `tokens` part is taken out before it reaches here, so only the sign-in
 * rule can touch it. Taps are followed from the start, so the one the app was opened from is caught.
 */
let connected: AppNativeBridge | null = null
let lastTap: string | null = null
const listeners = new Set<() => void>()

export function connectNativeBridge(bridge: AppNativeBridge) {
  connected = bridge
  followTaps(bridge.notifications, (url) => {
    lastTap = url
    for (const listener of listeners) listener()
  })
  for (const listener of listeners) listener()
}

/** The bridge, or null until it's connected. */
export const connectedBridge = () => connected

/** The last tap's address, or null when there's been none since the app opened. */
export const lastNotificationTap = () => lastTap

/** Calls the listener when the bridge connects or a tap comes. Returns a function that stops it. */
export function onNativeChange(listener: () => void): () => void {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
