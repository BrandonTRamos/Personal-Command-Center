import { env } from '$amplify/env/task-repeat'
import { decide, taskFromImage, type Image } from './decide'
import { createNext, undoNext } from './series'
import { dataSeriesStore } from './store'
import { ensureMaintenanceNext, settleMaintenanceUndo, syncMaintenanceArchive } from '../../../src/lib/maintenanceStore'
import { iamMaintenanceStore, initDataClient } from '../../runtime/dataClient'

const client = await initDataClient(env)
const maintenanceStore = iamMaintenanceStore(client)
const series = dataSeriesStore(client)
const TIMEZONE = process.env.APP_TIMEZONE ?? 'America/New_York'
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE }).format(new Date())

type StreamEvent = { Records: { eventName?: string; dynamodb?: { OldImage?: Image; NewImage?: Image } }[] }

export const handler = async (event: StreamEvent) => {
  for (const record of event.Records) {
    const before = taskFromImage(record.dynamodb?.OldImage)
    const after = taskFromImage(record.dynamodb?.NewImage)
    const action = decide(before, after)
    if (after?.maintenanceId && before) {
      if (after.id === after.maintenanceId && before.maintenanceArchived !== after.maintenanceArchived)
        await syncMaintenanceArchive(maintenanceStore, after.maintenanceId)
      if (action?.kind === 'next') await ensureMaintenanceNext(maintenanceStore, after.id)
      if (action?.kind === 'undo') await settleMaintenanceUndo(maintenanceStore, after.id, before.doneAt)
      continue
    }
    if (action?.kind === 'next') await createNext(series, action.task, today())
    if (action?.kind === 'undo') await undoNext(series, action.task)
  }
}
