import type { NativeBridge } from './bridge'
import { followTaps } from './diagnostics'

/**
 * Holds the native bridge the iPhone app is running with, connected by `main.tsx` as the app starts (never in the Web
 * app), and the last notification tap's address. For ticket 05's diagnostics row. Taps are followed from the start, so
 * the one the app was opened from is caught.
 */
let connected: NativeBridge | null = null
let lastTap: string | null = null
const listeners = new Set<() => void>()

export function connectNativeBridge(bridge: NativeBridge) {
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
