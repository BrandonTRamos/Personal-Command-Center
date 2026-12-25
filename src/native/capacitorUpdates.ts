import { registerPlugin } from '@capacitor/core'
import type { NativeUpdates } from './updates'

/** `UpdatesPlugin.swift`, whose `jsName` this must be. */
export function capacitorUpdates(): NativeUpdates {
  const plugin = registerPlugin<NativeUpdates>('Updates')
  return {
    testFlightRelease: () => plugin.testFlightRelease(),
    openTestFlight: () => plugin.openTestFlight(),
  }
}
