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
  /**
   * The tap the app was opened from, given once: the address it goes to (`/?note=<id>` and so on), or none. A tap that
   * came while no page was listening is kept for this too.
   */
  openedFrom(): Promise<{ url?: string }>
  /** Calls the listener with each tap's address while the app is open. Returns a function that stops it. */
  onTap(listener: (tap: { url: string }) => void): () => void
  /** The number on the app's icon; 0 clears it. */
  setBadge(options: { count: number }): Promise<void>
}

/** iOS's answer, in its own terms: `provisional` and `ephemeral` notify quietly. */
export type Permission = 'granted' | 'denied' | 'not-asked' | 'provisional' | 'ephemeral' | 'unknown'
