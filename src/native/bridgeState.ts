import type { NativeBridge } from './bridge'

/**
 * Holds the native bridge the iPhone app is running with, connected by `main.tsx` as the app starts (never in the Web
 * app). Keeps no side effects on load so the Web app's build drops it cleanly.
 */
let connected: NativeBridge | null = null
const listeners = new Set<() => void>()
let waiting: { promise: Promise<NativeBridge>; resolve: (bridge: NativeBridge) => void } | null = null

export function connectNativeBridge(bridge: NativeBridge) {
  connected = bridge
  waiting?.resolve(bridge)
  waiting = null
  for (const listener of listeners) listener()
}

/** The bridge, or null until it's connected. */
export const connectedBridge = () => connected

/** Resolves with the bridge as soon as `main.tsx` connects it. */
export const waitForBridge = (): Promise<NativeBridge> => {
  if (connected) return Promise.resolve(connected)
  if (!waiting) {
    let resolve!: (bridge: NativeBridge) => void
    const promise = new Promise<NativeBridge>((r) => {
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
