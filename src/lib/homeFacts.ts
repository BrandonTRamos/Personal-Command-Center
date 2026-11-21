// Home profile (House > Home): rules for Home facts, shared by the app and the agent tools. No DOM or AWS imports.
import type { HomeFact, Task } from '../data/types'

export const HOME_FACT_LABEL_MAX = 200
export const HOME_FACT_VALUE_MAX = 1000
export const HOME_FACT_AREA_MAX = 200

/** What the user or an agent sets on a fact (not who added it or when). */
export type HomeFactFields = Pick<HomeFact, 'label' | 'value' | 'area'>
export type HomeFactInput = { [K in keyof HomeFactFields]?: unknown }

/** How each field is named in error messages: the agent tools' argument names by default. */
export const MCP_HOME_FACT_NAMES: Record<keyof HomeFactFields, string> = { label: 'label', value: 'value', area: 'area' }
export const APP_HOME_FACT_NAMES: Record<keyof HomeFactFields, string> = { label: 'Label', value: 'Value', area: 'Area' }

type Check = { ok: true; fields: HomeFactFields } | { ok: false; error: string; existingId?: string }

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

/** An area spelled like an existing one (Job areas first, then other facts' areas) that differs only by case; else as typed. */
export function matchArea(area: string, existing: string[]): string {
  return existing.find((a) => same(a, area)) ?? area
}

const LIMITS: [keyof HomeFactFields, number][] = [['label', HOME_FACT_LABEL_MAX], ['value', HOME_FACT_VALUE_MAX], ['area', HOME_FACT_AREA_MAX]]

/**
 * Trimmed fields, or why they can't be saved. The area takes an existing spelling (`matchArea`). A second fact with
 * the same label and area (ignoring case) is refused with the existing fact's id; `id` is the fact being edited.
 */
export function checkHomeFact(
  input: HomeFactInput,
  context: { facts: HomeFact[]; areas: string[]; id?: string },
  names: Record<keyof HomeFactFields, string> = MCP_HOME_FACT_NAMES,
): Check {
  const fields: Partial<HomeFactFields> = {}
  for (const [key, max] of LIMITS) {
    const raw = input[key]
    if (raw !== undefined && raw !== null && typeof raw !== 'string') return { ok: false, error: `${names[key]} must be a string` }
    const value = (raw ?? '').trim()
    if (!value) return { ok: false, error: `${names[key]} is required` }
    if (value.length > max) return { ok: false, error: `${names[key]} must be at most ${max} characters` }
    fields[key] = value
  }
  const area = matchArea(fields.area!, [...context.areas, ...context.facts.map((f) => f.area)])
  fields.area = area
  const existing = context.facts.find((f) => f.id !== context.id && same(f.area, area) && same(f.label, fields.label!))
  if (existing) return { ok: false, error: `${area} already has “${existing.label}”`, existingId: existing.id }
  return { ok: true, fields: fields as HomeFactFields }
}

const byName = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base' })
const byLabel = (a: HomeFact, b: HomeFact) => byName(a.label, b.label) || a.id.localeCompare(b.id)

/** The Home view's list: one group per area, areas and labels alphabetical. */
export function homeFactGroups(facts: HomeFact[]): { area: string; facts: HomeFact[] }[] {
  const groups = new Map<string, { area: string; facts: HomeFact[] }>()
  for (const f of facts) {
    const key = f.area.toLowerCase()
    const group = groups.get(key) ?? { area: f.area, facts: [] }
    group.facts.push(f)
    groups.set(key, group)
  }
  return [...groups.values()].sort((a, b) => byName(a.area, b.area)).map((g) => ({ ...g, facts: g.facts.sort(byLabel) }))
}

/** The facts filed under a Job's area, for its details. */
export function factsForArea(facts: HomeFact[], area: string | undefined): HomeFact[] {
  if (!area) return []
  return facts.filter((f) => same(f.area, area)).sort(byLabel)
}

/** Every House Job's area, once each, alphabetical: the spellings new facts' areas are matched to. */
export function jobAreas(tasks: Pick<Task, 'maintenanceId' | 'maintenanceArea'>[]): string[] {
  const byKey = new Map<string, string>()
  for (const t of tasks) {
    const area = t.maintenanceId && t.maintenanceArea?.trim()
    if (area && !byKey.has(area.toLowerCase())) byKey.set(area.toLowerCase(), area)
  }
  return [...byKey.values()].sort(byName)
}

/** How a fact is named in messages ("Couldn't delete “…”"). */
export function homeFactLabel(fact: Pick<HomeFact, 'label'>): string {
  const name = fact.label.trim()
  return name.length > 40 ? `${name.slice(0, 39)}…` : name
}
