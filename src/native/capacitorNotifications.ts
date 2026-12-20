import { registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import type { NativeNotifications } from './notifications'

/** `NotificationsPlugin.swift`, whose `jsName` this must be. */
interface NotificationsPlugin extends Omit<NativeNotifications, 'onTap'> {
  addListener(event: 'tap', listener: (tap: { url: string }) => void): Promise<PluginListenerHandle>
}

export function capacitorNotifications(): NativeNotifications {
  const plugin = registerPlugin<NotificationsPlugin>('Notifications')
  return {
    permission: () => plugin.permission(),
    requestPermission: () => plugin.requestPermission(),
    register: () => plugin.register(),
    savedAddress: () => plugin.savedAddress(),
    unregister: () => plugin.unregister(),
    openedFrom: () => plugin.openedFrom(),
    onTap: (listener) => {
      const added = plugin.addListener('tap', listener)
      // A listener that couldn't be added has nothing to remove.
      added.catch(() => {})
      return () =>
        void added.then(
          (handle) => handle.remove(),
          () => {},
        )
    },
    setBadge: (options) => plugin.setBadge(options),
    removeDelivered: () => plugin.removeDelivered(),
  }
}
