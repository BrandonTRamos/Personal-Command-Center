import { useEffect, useState } from 'react'
import { DEFAULT_SETTINGS, type NotifySettings } from '../../amplify/functions/notify/plan'
import { backendConfigured, client } from './backend'

export type NotificationSettingsApi = {
  /** Null while loading. */
  settings: NotifySettings | null
  save: (settings: NotifySettings) => Promise<void>
}

const ID = 'default'

function useLocalSettings(): NotificationSettingsApi {
  const [settings, setSettings] = useState<NotifySettings>(DEFAULT_SETTINGS)
  return { settings, save: async (next) => setSettings(next) }
}

function useBackendSettings(): NotificationSettingsApi {
  const [settings, setSettings] = useState<NotifySettings | null>(null)
  const [exists, setExists] = useState(false)

  useEffect(() => {
    void client!.models.NotificationSettings.get({ id: ID }).then(({ data }) => {
      setExists(Boolean(data))
      setSettings(
        data
          ? {
              briefEnabled: data.briefEnabled,
              briefTime: data.briefTime,
              remindersEnabled: data.remindersEnabled,
              reminderMinutes: data.reminderMinutes,
              briefingsEnabled: data.briefingsEnabled ?? DEFAULT_SETTINGS.briefingsEnabled,
              ordersEnabled: data.ordersEnabled ?? DEFAULT_SETTINGS.ordersEnabled,
            }
          : DEFAULT_SETTINGS,
      )
    })
  }, [])

  const save = async (next: NotifySettings) => {
    const row = { id: ID, ...next }
    const res = exists
      ? await client!.models.NotificationSettings.update(row)
      : await client!.models.NotificationSettings.create(row)
    if (res.errors?.length) throw new Error(res.errors[0].message)
    setExists(true)
    setSettings(next)
  }

  return { settings, save }
}

/** What notifications are sent and when. Shared by every device; each device still turns notifications on itself. */
export const useNotificationSettings = backendConfigured ? useBackendSettings : useLocalSettings
