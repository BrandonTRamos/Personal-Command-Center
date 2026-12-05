import type { AppNativeBridge } from './bridge'

/**
 * Holds the native bridge the iPhone app is running with, connected as the app starts (never in the Web app). The
 * bridge's `tokens` part is taken out before it reaches here, so only the sign-in rule can touch it. Keeps no side
 * effects on load so the Web app's build drops it cleanly.
 */
let connected: AppNativeBridge | null = null
const listeners = new Set<() => void>()
let waiting: { promise: Promise<AppNativeBridge>; resolve: (bridge: AppNativeBridge) => void } | null = null

export function connectNativeBridge(bridge: AppNativeBridge) {
  connected = bridge
  waiting?.resolve(bridge)
  waiting = null
  for (const listener of listeners) listener()
}

/** The bridge, or null until it's connected. */
export const connectedBridge = () => connected

/** Resolves with the bridge as soon as `main.tsx` connects it. */
export const waitForBridge = (): Promise<AppNativeBridge> => {
  if (connected) return Promise.resolve(connected)
  if (!waiting) {
    let resolve!: (bridge: AppNativeBridge) => void
    const promise = new Promise<AppNativeBridge>((r) => {
      resolve = r
    })
    waiting = { promise, resolve }
  }
  return waiting.promise
}

/** Calls the listener when the bridge connects. Returns a function that stops it. */
export function onNativeChange(listener: () => void): () => void {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
