/** Maintenance service history is retained even when ordinary repeat occurrences expire. */
export function expiredRepeat(
  task: { done?: boolean | null; doneAt?: string | null; repeat?: string | null; maintenanceId?: string | null },
  cutoff: string,
) {
  return !!(task.done && task.doneAt && task.doneAt < cutoff && task.repeat && !task.maintenanceId)
}
