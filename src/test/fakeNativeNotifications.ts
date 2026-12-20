import type { NativeNotifications, Permission } from '../native/notifications'

/** Stands in for `NotificationsPlugin.swift` and `Push.swift`, whose state outlasts the page. */
export class FakeNativeNotifications {
  /** What iOS says now. */
  permission: Permission = 'not-asked'
  /** What the person chooses when asked (iOS asks only while it's `not-asked`). */
  choice: 'granted' | 'denied' = 'granted'
  /** How many times iOS's question was shown. */
  asked = 0
  /** The address Apple gives, or null when it gives none (as without the push entitlement). */
  address: string | null = 'f'.repeat(64)
  /** The last registered address mirrored in UserDefaults, surviving web-storage eviction until `unregister()`. */
  persistedAddress: string | null = null
  /** Whether the phone is currently registered for remote notifications with Apple. */
  registered = false
  /** How many times the address was asked for. */
  registrations = 0
  /** How many times the phone unregistered from remote notifications. */
  unregistrations = 0
  /** The number on the icon. */
  badge = 0
  /** Notifications sitting on the lock screen and Notification Centre. */
  delivered = 0
  /** How many times delivered notifications were cleared. */
  removedDelivered = 0
  #pendingTap: string | null = null
  #listeners = new Set<(tap: { url: string }) => void>()

  /** The person taps a notification: handed to a page that listens, else kept for `openedFrom`, as `Push.swift` does. */
  tap(url: string) {
    if (this.#listeners.size) for (const listener of this.#listeners) listener({ url })
    else this.#pendingTap = url
  }

  /** The page has gone, as when iOS ends the web process: its listeners with it. */
  forgetListeners() {
    this.#listeners.clear()
  }

  forPage(page: { open: boolean }): NativeNotifications {
    const gone = () => new Promise<never>(() => {})
    return {
      permission: async () => (page.open ? { permission: this.permission } : gone()),
      requestPermission: async () => {
        if (!page.open) return gone()
        if (this.permission === 'not-asked') {
          this.asked += 1
          this.permission = this.choice
        }
        return { permission: this.permission }
      },
      register: async () => {
        if (!page.open) return gone()
        this.registrations += 1
        if (this.address === null)
          throw Object.assign(new Error('Apple gave no push address'), { code: 'NOT_REGISTERED' })
        this.registered = true
        this.persistedAddress = this.address
        return { address: this.address }
      },
      savedAddress: async () => (page.open ? { address: this.persistedAddress } : gone()),
      unregister: async () => {
        if (!page.open) return gone()
        this.unregistrations += 1
        this.registered = false
        this.persistedAddress = null
        this.#pendingTap = null
      },
      openedFrom: async () => {
        if (!page.open) return gone()
        const url = this.#pendingTap
        this.#pendingTap = null
        return url === null ? {} : { url }
      },
      onTap: (listener) => {
        if (!page.open) return () => {}
        this.#listeners.add(listener)
        return () => void this.#listeners.delete(listener)
      },
      setBadge: async ({ count }) => {
        if (!page.open) return gone()
        this.badge = count
      },
      removeDelivered: async () => {
        if (!page.open) return gone()
        this.removedDelivered += 1
        this.delivered = 0
      },
    }
  }
}
