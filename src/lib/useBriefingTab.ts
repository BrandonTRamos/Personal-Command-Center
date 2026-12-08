import { useState } from 'react'
import type { BriefingTab } from './briefings'

/** Which category tab or pill is showing: the one picked, else the first with anything in it (All on the phone). */
export function useBriefingTab(tabs: BriefingTab[]) {
  const [picked, setPicked] = useState<string | null>(null)
  const active = tabs.find((t) => t.id === picked) ?? tabs.find((t) => t.items.length > 0) ?? tabs[0]
  return [active, setPicked] as const
}
