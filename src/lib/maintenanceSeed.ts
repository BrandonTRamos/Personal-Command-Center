import seed from '../data/maintenance.json'
import type { Task } from '../data/types'
import { maintenanceSchedule, type MaintenanceGroup } from './maintenance'

export function missingJobs(groups: MaintenanceGroup[]) {
  const imported = new Set(groups.map((g) => g.id))
  return seed.filter((job) => !imported.has(job.id)).length
}

export function maintenanceSeed(today: string): Task[] {
  return seed.map((row) => ({
    id: row.id,
    maintenanceId: row.id,
    title: row.title,
    description: row.instructions,
    notes: row.notes,
    maintenanceArea: row.area,
    maintenanceWho: row.who,
    maintenanceFrequency: row.frequency,
    maintenanceArchived: false,
    done: false,
    category: 'Home',
    priority: 'normal',
    ...maintenanceSchedule({ maintenanceFrequency: row.frequency } as Task, { due: null }, today),
  }))
}
