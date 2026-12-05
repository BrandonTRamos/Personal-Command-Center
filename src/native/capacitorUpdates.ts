import { registerPlugin } from '@capacitor/core'
import type { NativeUpdates } from './updates'

/** `UpdatesPlugin.swift`, whose `jsName` this must be. */
type UpdatesPlugin = NativeUpdates

export function capacitorUpdates(): NativeUpdates {
  const plugin = registerPlugin<UpdatesPlugin>('Updates')
  return {
    deployedCommit: () => plugin.deployedCommit(),
    openTestFlight: () => plugin.openTestFlight(),
  }
}
