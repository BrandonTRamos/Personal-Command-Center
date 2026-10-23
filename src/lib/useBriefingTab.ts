import { useState } from 'react'
import type { BriefingTab } from './briefings'

/**
 * Which category tab is showing: the one picked, else the first with anything in it. Falls back when the picked
 * one disappears (Other goes once its last briefing expires).
 */
export function useBriefingTab(tabs: BriefingTab[]) {
  const [picked, setPicked] = useState<string | null>(null)
  const active = tabs.find((t) => t.id === picked) ?? tabs.find((t) => t.items.length > 0) ?? tabs[0]
  return [active, setPicked] as const
}
