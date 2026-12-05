import type { NativeBridge } from './bridge'
import { capacitorNotifications } from './capacitorNotifications'
import { capacitorTokens } from './capacitorTokens'
import { capacitorUpdates } from './capacitorUpdates'

/**
 * The native bridge over our Swift plugins. Only this and the files it is made from import `@capacitor/core`, and
 * only code loaded behind a literal `import.meta.env.MODE === 'iphone'` branch imports this (with `import()`), so the
 * Web app's build stays byte for byte the same (`docs/iphone/README.md`, "The web build").
 */
export function capacitorBridge(): NativeBridge {
  return {
    notifications: capacitorNotifications(),
    tokens: capacitorTokens(),
    updates: capacitorUpdates(),
  }
}
