/**
 * Notifications on the phone (`NotificationsPlugin.swift`, over `Push.swift`): the native bridge's first part. What
 * it answers can hold the phone's push address: never log it, or put it in an error.
 */
export interface NativeNotifications {
  /** Whether the app may notify, without asking. */
  permission(): Promise<{ permission: Permission }>
  /** Asks, the first time; after that iOS doesn't ask again, and this says what was chosen. */
  requestPermission(): Promise<{ permission: Permission }>
  /** The phone's Apple push address. Rejects (`NOT_REGISTERED`) when Apple gives none. */
  register(): Promise<{ address: string }>
  /** The last registered Apple push address kept outside web storage, or null once unregistered / never enabled. */
  savedAddress(): Promise<{ address: string | null }>
  /** Stops receiving remote notifications from Apple on this phone. */
  unregister(): Promise<void>
  /**
   * The tap the app was opened from, given once: the address it goes to (`/?note=<id>` and so on), or none. A tap that
   * came while no page was listening is kept for this too.
   */
  openedFrom(): Promise<{ url?: string }>
  /** Calls the listener with each tap's address while the app is open. Returns a function that stops it. */
  onTap(listener: (tap: { url: string }) => void): () => void
  /** The number on the app's icon; 0 clears it. */
  setBadge(options: { count: number }): Promise<void>
  /** Removes notifications already delivered to the lock screen and Notification Centre. */
  removeDelivered(): Promise<void>
}

/** iOS's answer, in its own terms: `provisional` and `ephemeral` notify quietly. */
export type Permission = 'granted' | 'denied' | 'not-asked' | 'provisional' | 'ephemeral' | 'unknown'

/** Whether iOS lets the app notify: `provisional` and `ephemeral` do, quietly. */
export const allowsNotifying = (permission: Permission): boolean =>
  permission === 'granted' || permission === 'provisional' || permission === 'ephemeral'

/** Translates iOS's permission into the three states `pushRegistration.ts` expects. */
export function toNotificationPermission(permission: Permission): NotificationPermission {
  if (allowsNotifying(permission)) return 'granted'
  return permission === 'denied' ? 'denied' : 'default'
}

/**
 * Hands `listener` the address of the tap the app was opened from, then of each tap while it's open, each once.
 * Listens before asking for the first, so no tap falls between the two. Returns a function that stops it; a tap after
 * that is kept for the next page.
 */
export function followTaps(notifications: NativeNotifications, listener: (url: string) => void): () => void {
  let stopped = false
  const stopListening = notifications.onTap(({ url }) => {
    if (!stopped) listener(url)
  })
  notifications.openedFrom().then(
    ({ url }) => {
      if (url !== undefined && !stopped) listener(url)
    },
    // Native code didn't answer: there's no tap to give, and the next one still comes by onTap.
    () => {},
  )
  return () => {
    stopped = true
    stopListening()
  }
}
