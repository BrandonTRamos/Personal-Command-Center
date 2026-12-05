import type { NativeBridge } from '../native/bridge'
import { FakeNativeNotifications } from './fakeNativeNotifications'
import { FakeNativeUpdates } from './fakeNativeUpdates'

/**
 * Stands in for the iPhone's native code, whose state outlasts the page. Each part is a fake of its own, for the test
 * to drive (a tap, a refusal) and read (the badge, how often iOS asked).
 */
export class FakeNativeBridge {
  readonly notifications = new FakeNativeNotifications()
  readonly updates = new FakeNativeUpdates()
  #endPage = () => {}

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
      updates: this.updates.forPage(page),
    }
  }
}
