import { useState } from 'react'
import type { BriefingTab } from './briefings'

/**
 * Which category tab or pill is showing: the one picked, else the first with anything in it (All on the phone). When
 * the picked one disappears (Other goes once its last briefing expires) the choice is forgotten, so a later
 * uncategorised briefing doesn't bring Other back as picked.
 */
export function useBriefingTab(tabs: BriefingTab[]) {
  const [picked, setPicked] = useState<string | null>(null)
  const pickedTab = tabs.find((t) => t.id === picked)
  if (picked !== null && !pickedTab) setPicked(null)
  const active = pickedTab ?? tabs.find((t) => t.items.length > 0) ?? tabs[0]
  return [active, setPicked] as const
}
