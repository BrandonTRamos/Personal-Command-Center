// Net worth's shared settings (the single NetWorthSettings row, id "default"): tracking start date defaults, validation,
// row mapping/saving, and display labels. Pure (no DOM or AWS imports), shared by the app and the MCP Lambda.
import type { NetWorthSettings } from '../data/types'
import { isISODate } from './dates'
import { saveOrder, writeEither, type ConditionError } from './eitherWrite'
import { chartDay } from './netWorthChart'

/** The single shared NetWorthSettings row's id. */
export const NET_WORTH_SETTINGS_ID = 'default'

/**
 * Default Net worth tracking start date when no NetWorthSettings row has been saved yet: Friday, Nov 27, 2026
 * (when all 15 accounts were entered, avoiding the Nov 26 partial-entry jump).
 */
export const DEFAULT_NET_WORTH_START_DATE = '2026-11-27'

/** A `NetWorthSettings` row as the data API returns it. */
export type NetWorthSettingsRow = {
  id: string
  startDate?: string | null
  createdAt?: string
  updatedAt?: string
}

/** The fields written when saving `NetWorthSettings`. */
export type NetWorthSettingsFields = { id: string; startDate: string | null }

/**
 * The active Net worth history start date from the stored row:
 * - No row saved yet (`null` / `undefined`): `DEFAULT_NET_WORTH_START_DATE` (`2026-11-27`).
 * - A saved row with `startDate` null or blank: `null` (explicitly cleared; start from the first Balance).
 * - A saved row with a valid `YYYY-MM-DD`: that day.
 * - A saved row with an unreadable string: `DEFAULT_NET_WORTH_START_DATE`.
 */
export function startDateFromRow(row: Pick<NetWorthSettingsRow, 'startDate'> | null | undefined): string | null {
  if (!row) return DEFAULT_NET_WORTH_START_DATE
  if (row.startDate === null || row.startDate === undefined || row.startDate === '') return null
  return isISODate(row.startDate) ? row.startDate : DEFAULT_NET_WORTH_START_DATE
}

/** A `NetWorthSettings` record from its stored row. */
export function settingsFromRow(row: NetWorthSettingsRow): NetWorthSettings {
  return {
    id: row.id,
    startDate: startDateFromRow(row),
    ...(row.createdAt !== undefined ? { createdAt: row.createdAt } : {}),
    ...(row.updatedAt !== undefined ? { updatedAt: row.updatedAt } : {}),
  }
}

/**
 * Saves the single NetWorthSettings row (id "default"): updates when a row was loaded (`exists`), else creates, and
 * tries the other write if another device created or deleted the row in the meantime.
 */
export function saveNetWorthSettingsRow<R extends { errors?: readonly ConditionError[] | null }>(
  settings: Pick<NetWorthSettings, 'id' | 'startDate'>,
  exists: boolean,
  model: { create: (row: NetWorthSettingsFields) => Promise<R>; update: (row: NetWorthSettingsFields) => Promise<R> },
): Promise<R> {
  const row: NetWorthSettingsFields = { id: settings.id, startDate: settings.startDate }
  return writeEither(saveOrder(exists ? 'saved' : 'none'), (kind) => model[kind](row))
}

export type StartDateCheck = { ok: true; startDate: string | null } | { ok: false; error: string }

/**
 * Checks a start date entered in the UI: blank clears it (`null`, starting from the first Balance); otherwise a real
 * calendar day (`YYYY-MM-DD`) on or before `today`.
 */
export function checkStartDate(input: unknown, today: string): StartDateCheck {
  if (input === null || input === undefined) return { ok: true, startDate: null }
  if (typeof input !== 'string') return { ok: false, error: 'The start date should be a real day, like 2026-11-27.' }
  const date = input.trim()
  if (!date) return { ok: true, startDate: null }
  if (!isISODate(date)) return { ok: false, error: 'The start date should be a real day, like 2026-11-27.' }
  if (date > today) return { ok: false, error: 'The start date can’t be in the future.' }
  return { ok: true, startDate: date }
}

/** How the Net worth card labels the current start date: "Nov 27" (with year if not this year), or "First balance". */
export function startDateLabel(startDate: string | null | undefined, today: string): string {
  if (!startDate || !isISODate(startDate)) return 'First balance'
  return chartDay(startDate, today)
}

/** Shown in place of the chart when there is only today to show. */
export function chartEmptyMessage(startDate: string | null | undefined, today: string): string {
  if (startDate && isISODate(startDate)) {
    if (startDate === today)
      return 'Your history starts today. Changes will show once another day passes, or pick an earlier start date.'
    if (startDate > today)
      return `Your history starts ${chartDay(startDate, today)}. Pick an earlier start date to see changes sooner.`
  }
  return 'Record a balance for an earlier day to see how your Net worth changes.'
}
