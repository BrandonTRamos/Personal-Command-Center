import type { NativeBridge } from '../native/bridge'
import { FakeNativeNotifications } from './fakeNativeNotifications'
import { FakeNativeTokens } from './fakeNativeTokens'
import { FakeNativeUpdates } from './fakeNativeUpdates'

/**
 * Stands in for the iPhone's native code, whose state outlasts the page. Each part is a fake of its own, for the test
 * to drive (a tap, a refusal) and read (the badge, how often iOS asked, what is in the keychain).
 */
export class FakeNativeBridge {
  readonly notifications: FakeNativeNotifications
  readonly tokens: FakeNativeTokens
  readonly updates: FakeNativeUpdates
  #endPage = () => {}

  constructor(
    notifications = new FakeNativeNotifications(),
    tokens = new FakeNativeTokens(),
    updates = new FakeNativeUpdates(),
  ) {
    this.notifications = notifications
    this.tokens = tokens
    this.updates = updates
  }

  /**
   * Connects a page to native code, in place of the one before. The one before is cut off, as when iOS ends the web
   * process: whatever it does from then on goes nowhere.
   */
  openPage(): NativeBridge {
    this.#endPage()
    const page = { open: true }
    this.#endPage = () => {
      page.open = false
      this.notifications.forgetListeners()
    }
    return {
      notifications: this.notifications.forPage(page),
      tokens: this.tokens.forPage(page),
      updates: this.updates.forPage(page),
    }
  }

  /** iOS ends the web process. Native code carries on. */
  endPage() {
    this.#endPage()
  }

  /**
   * The app ends, and its page with it: iOS ends it, the person swipes it away, or the phone restarts. Returns native
   * code as the next launch finds it, keeping what is stored on the phone.
   */
  endApp(): FakeNativeBridge {
    this.#endPage()
    return new FakeNativeBridge(this.notifications, this.tokens, this.updates)
  }
}
