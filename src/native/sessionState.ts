import type { IphoneSession } from './iphoneSession'

/**
 * Holds the iPhone app's keychain-backed sign-in session, connected by `iphoneStart.ts` before `<SignedIn />` mounts
 * (never in the Web app). Side-effect-free so the Web build drops it completely.
 */
let connected: IphoneSession | null = null

export function connectIphoneSession(session: IphoneSession | null) {
  connected = session
}

/** The iPhone sign-in session, or null in the Web app and demo mode. */
export const connectedIphoneSession = () => connected
