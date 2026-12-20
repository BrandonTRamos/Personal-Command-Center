import { useCallback, useEffect, useState } from 'react'
import { DEFAULT_SETTINGS, type NotifySettings } from '../../amplify/functions/notify/plan'
import { backendConfigured, client } from './backend'
import { saveOrder, writeEither, type Write } from './eitherWrite'
import { loadOutcome, type LoadOutcome } from './notificationSettings'

export type NotificationSettingsApi = {
  /** Null while loading or after a failed load. */
  settings: NotifySettings | null
  /** True when the saved settings couldn't be loaded; `retry` tries again. */
  failed: boolean
  retry: () => void
  save: (settings: NotifySettings) => Promise<void>
}

const ID = 'default'

function useLocalSettings(): NotificationSettingsApi {
  const [settings, setSettings] = useState<NotifySettings>(DEFAULT_SETTINGS)
  return { settings, failed: false, retry: () => {}, save: async (next) => setSettings(next) }
}

function useBackendSettings(): NotificationSettingsApi {
  const [outcome, setOutcome] = useState<LoadOutcome | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let live = true
    client!.models.NotificationSettings.get({ id: ID }).then(
      (res) => live && setOutcome(loadOutcome(res)),
      (err: unknown) => {
        console.error('Could not load notification settings', err)
        if (live) setOutcome({ kind: 'failed' })
      },
    )
    return () => {
      live = false
    }
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- retry increments attempt to repeat the read for the same settings ID
  }, [attempt])

  const retry = useCallback(() => {
    setOutcome(null)
    setAttempt((n) => n + 1)
  }, [])

  const save = async (next: NotifySettings) => {
    if (!outcome || outcome.kind === 'failed') throw new Error('Settings not loaded')
    const row = { id: ID, ...next }
    const write = (op: Write) =>
      op === 'update'
        ? client!.models.NotificationSettings.update(row)
        : client!.models.NotificationSettings.create(row)
    // The row appeared (another device) or vanished since loading: writeEither tries the other write.
    const res = await writeEither(saveOrder(outcome.kind), write)
    if (res.errors?.length) throw new Error(res.errors[0].message)
    setOutcome({ kind: 'saved', settings: next })
  }

  return {
    settings: outcome && outcome.kind !== 'failed' ? outcome.settings : null,
    failed: outcome?.kind === 'failed',
    retry,
    save,
  }
}

/** What notifications are sent and when. Shared by every device; each device still turns notifications on itself. */
export const useNotificationSettings = backendConfigured ? useBackendSettings : useLocalSettings
