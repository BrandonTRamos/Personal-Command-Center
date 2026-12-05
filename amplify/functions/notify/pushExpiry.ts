/**
 * An undelivered notification expires after 15 minutes, whichever push service carries it (web push's `TTL`, Apple's
 * `apns-expiration`). Imports nothing, so `apple.ts`, which the iPhone test script reaches, can share it.
 */
export const PUSH_TTL_SECONDS = 15 * 60
