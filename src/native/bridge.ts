import type { NativeNotifications } from './notifications'
import type { NativeTokens } from './tokens'
import type { NativeUpdates } from './updates'

/**
 * The iPhone app's one way to native code: nothing else in the app touches it. `capacitorBridge.ts` makes it over our
 * own Swift plugins, and tests use `FakeNativeBridge` (`src/test/fakeNativeBridge.ts`). Each part has its own file
 * here, its own Swift plugin (registered in `CommandViewController.swift`) and its own fake. To add one, follow
 * "Adding to the native bridge" in `docs/iphone/README.md`.
 */
export interface NativeBridge {
  notifications: NativeNotifications
  tokens: NativeTokens
  updates: NativeUpdates
}

/** What the rest of the app may reach: `tokens` stays with the sign-in rule alone. */
export type AppNativeBridge = Omit<NativeBridge, 'tokens'>
